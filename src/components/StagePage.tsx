import React, { useState, useRef, useEffect } from "react";
import { meeting } from "@microsoft/teams-js";
import { PRODUCTION_APP_URL } from "../config";
import { isCurrentUserMeetingOrganizer } from "../utils/teams-utils";
import { useLiveShare } from "./LiveShareContext";

/**
 * StagePage
 * - Organizer dashboard with control buttons
 * - Organizer-only drawing: viewers watch in real-time
 * - Broadcasts drawing events to viewer instances via Live Share
 * - Contains canvas control buttons and interactive canvas for hosts
 */
export const StagePage: React.FC = () => {
  // Live Share context
  const { bus, flags, phase, loading: liveShareLoading, error } = useLiveShare();

  // Host detection
  const [isHost, setIsHost] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Local state
  const [editingEnabled, setEditingEnabled] = useState(false);
  const [canvasesVisible, setCanvasesVisible] = useState(false);
  const [collectedCanvases, setCollectedCanvases] = useState<Map<string, any>>(new Map());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageContextRef = useRef<CanvasRenderingContext2D | null>(null);

  // Drawing state for stage canvas
  const [isDrawing, setIsDrawing] = useState(false);
  const [lastPoint, setLastPoint] = useState<{ x: number; y: number } | null>(null);
  const rightEraseRef = useRef(false); // tracks an in-progress right-button erase stroke

  // Zoom and pan state
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastPanPoint, setLastPanPoint] = useState<{ x: number; y: number } | null>(null);

  // Canvas resize ratio for shared canvases
  const [canvasResizeRatio, setCanvasResizeRatio] = useState(0.6); // Default 60% size

  // Canvas grid configuration for shared canvases
  const [canvasGridCols, setCanvasGridCols] = useState<number>(3); // Default to 3 columns

  // Predefined grid options
  const GRID_OPTIONS = [
    { label: "1 per row", value: 1 },
    { label: "2 per row", value: 2 },
    { label: "3 per row", value: 3 },
    { label: "4 per row", value: 4 },
    { label: "5 per row", value: 5 },
    { label: "6 per row", value: 6 },
    { label: "8 per row", value: 8 },
    { label: "Auto (Square)", value: 0 } // 0 means use automatic calculation
  ];

  // Host detection - one-time initialization
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const hostDetected = await isCurrentUserMeetingOrganizer();
        if (mounted) setIsHost(hostDetected);
      } catch (e) {
        console.error("[StagePage] ❌ Error during host detection:", e);
        if (mounted) setIsHost(false); // Default to viewer mode on error
      } finally {
        if (mounted) setAuthLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Initialize editing state from Live Share flags
  useEffect(() => {
    if (flags) {
      const currentEditingState = flags.get("editingEnabled");
      setEditingEnabled(Boolean(currentEditingState));
    }
  }, [flags]);

  // Initialize stage canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    // Set up canvas
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.imageSmoothingEnabled = true;

    // Ensure white background
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    stageContextRef.current = context;

    // Set canvas size - now we keep it at a fixed larger size for scrolling
    const initializeCanvas = () => {
      // Set fixed canvas size that's larger than the container for scrolling
      const canvasWidth = 1200;
      const canvasHeight = 800;

      if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;

        // Ensure white background
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        // Redraw collected canvases if they exist
        if (canvasesVisible && collectedCanvases.size > 0) {
          drawCanvasGrid();
        }
      }
    };

    initializeCanvas();
    window.addEventListener('resize', initializeCanvas);

    return () => {
      window.removeEventListener('resize', initializeCanvas);
    };
  }, [canvasesVisible, collectedCanvases]);

  // Handle redrawing when shared canvases change (without affecting zoom/pan)
  useEffect(() => {
    if (canvasesVisible && collectedCanvases.size > 0) {
      console.log('[StagePage] Redrawing shared canvases');
      drawCanvasGrid();
    }
  }, [collectedCanvases, canvasesVisible]);

  // Apply zoom and pan transformations when they change and redraw canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = stageContextRef.current;
    if (!canvas || !context) return;

    console.log('[StagePage] Applying zoom/pan transformation and redrawing:', { zoomLevel, panOffset });

    // Save any existing drawing content (annotations) before clearing
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);

    // Clear canvas with identity matrix
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);

    // Draw white background
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    // Redraw shared canvases at fixed positions (if visible)
    if (canvasesVisible && collectedCanvases.size > 0) {
      drawCanvasGrid();
    }

    // Apply the zoom/pan transformation
    context.translate(panOffset.x, panOffset.y);
    context.scale(zoomLevel, zoomLevel);

    // Redraw the existing annotations with the new transformation
    // We need to create a temporary canvas to extract just the annotation layer
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const tempContext = tempCanvas.getContext('2d');

    if (tempContext) {
      tempContext.putImageData(imageData, 0, 0);

      // Create a mask to isolate annotations (everything that's not white background or shared canvases)
      // For now, we'll redraw all previous content - in a full implementation,
      // we'd need to separate annotation layers from background layers
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
    }
  }, [zoomLevel, panOffset, canvasesVisible, collectedCanvases]);

  // Simple function to apply current zoom/pan transformation
  const applyTransformation = () => {
    const context = stageContextRef.current;
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.translate(panOffset.x, panOffset.y);
      context.scale(zoomLevel, zoomLevel);
    }
  };

  // ---- Viewer replay functions for host drawing commands ----
  const replayHostDrawStart = (event: any) => {
    const context = stageContextRef.current;
    if (!context) return;

    // Apply transformation
    applyTransformation();

    // Set drawing properties based on event data
    if (event.isErase) {
      context.globalCompositeOperation = 'destination-out';
      context.lineWidth = event.lineWidth || 20;
    } else {
      context.globalCompositeOperation = 'source-over';
      context.strokeStyle = event.strokeStyle || '#ff0000';
      context.lineWidth = event.lineWidth || 3;
      context.globalAlpha = event.globalAlpha || 0.8;
    }

    context.beginPath();
    context.moveTo(event.point.x, event.point.y);
    console.log('[StagePage] Viewer: Replayed host draw start at', event.point);
  };

  const replayHostDrawMove = (event: any) => {
    const context = stageContextRef.current;
    if (!context) return;

    context.lineTo(event.point.x, event.point.y);
    context.stroke();
    console.log('[StagePage] Viewer: Replayed host draw move to', event.point);
  };

  const replayHostDrawEnd = (event: any) => {
    const context = stageContextRef.current;
    if (!context) return;

    context.beginPath();
    // Reset composite mode after erase
    if (event.wasErase) {
      context.globalCompositeOperation = 'source-over';
    }
    console.log('[StagePage] Viewer: Replayed host draw end');
  };

  const replayHostClear = (event: any) => {
    const canvas = canvasRef.current;
    const context = stageContextRef.current;

    if (!canvas || !context) return;

    console.log('[StagePage] Viewer: Replaying host clear operation:', event.clearType);

    // Clear everything with identity transformation
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    // If it was annotations-only clear, redraw shared canvases
    if (event.clearType === 'annotations' && canvasesVisible && collectedCanvases.size > 0) {
      drawCanvasGrid();
    }

    // Restore transformation
    applyTransformation();

    console.log('[StagePage] Viewer: Host clear operation replayed');
  };

  const replayHostZoomPan = (event: any) => {
    console.log('[StagePage] Viewer: Replaying host zoom/pan:', event);
    setZoomLevel(event.zoomLevel);
    setPanOffset(event.panOffset);
  };

  // ---- Host broadcasting functions ----
  const broadcastHostDrawStart = async (point: { x: number; y: number }, isErase: boolean, strokeStyle?: string, lineWidth?: number, globalAlpha?: number) => {
    if (!isHost || !bus) return;

    try {
      await bus.send({
        type: 'hostDrawStart',
        point,
        isErase,
        strokeStyle,
        lineWidth,
        globalAlpha,
        timestamp: Date.now()
      });
      console.log('[StagePage] Host: Broadcasted draw start');
    } catch (error) {
      console.error('[StagePage] Host: Failed to broadcast draw start:', error);
    }
  };

  const broadcastHostDrawMove = async (point: { x: number; y: number }) => {
    if (!isHost || !bus) return;

    try {
      await bus.send({
        type: 'hostDrawMove',
        point,
        timestamp: Date.now()
      });
    } catch (error) {
      console.error('[StagePage] Host: Failed to broadcast draw move:', error);
    }
  };

  const broadcastHostDrawEnd = async (wasErase: boolean) => {
    if (!isHost || !bus) return;

    try {
      await bus.send({
        type: 'hostDrawEnd',
        wasErase,
        timestamp: Date.now()
      });
      console.log('[StagePage] Host: Broadcasted draw end');
    } catch (error) {
      console.error('[StagePage] Host: Failed to broadcast draw end:', error);
    }
  };

  const broadcastHostClear = async (clearType: 'all' | 'annotations') => {
    if (!isHost || !bus) return;

    try {
      await bus.send({
        type: 'hostClearCanvas',
        clearType,
        timestamp: Date.now()
      });
      console.log('[StagePage] Host: Broadcasted clear canvas:', clearType);
    } catch (error) {
      console.error('[StagePage] Host: Failed to broadcast clear canvas:', error);
    }
  };

  const broadcastHostZoomPan = async (newZoomLevel: number, newPanOffset: { x: number; y: number }) => {
    if (!isHost || !bus) return;

    try {
      await bus.send({
        type: 'hostZoomPan',
        zoomLevel: newZoomLevel,
        panOffset: newPanOffset,
        timestamp: Date.now()
      });
      console.log('[StagePage] Host: Broadcasted zoom/pan change');
    } catch (error) {
      console.error('[StagePage] Host: Failed to broadcast zoom/pan:', error);
    }
  };

  // Live Share event listener for collecting canvas data and host drawing commands
  useEffect(() => {
    if (!bus || liveShareLoading) {
      console.log('[StagePage] Live Share bus not ready yet, skipping event listener setup');
      return;
    }

    console.log('[StagePage] Setting up Live Share event listener for canvas data and host drawing');

    const handleLiveShareEvent = (event: any) => {
      console.log('[StagePage] Received Live Share event:', event);

      switch (event.type) {
        case 'canvasData':
          console.log('[StagePage] Received canvas data from:', event.userName);

          setCollectedCanvases(prev => {
            const newCanvases = new Map(prev);
            newCanvases.set(event.userId, {
              imageData: event.imageData,
              width: event.width,
              height: event.height,
              userName: event.userName,
              userId: event.userId,
              timestamp: event.timestamp
            });

            console.log('[StagePage] Canvas collection updated, total canvases:', newCanvases.size);
            return newCanvases;
          });
          break;

        case 'hostDrawStart':
          if (!isHost) {
            console.log('[StagePage] Viewer: Received host draw start at', event.point);
            replayHostDrawStart(event);
          }
          break;

        case 'hostDrawMove':
          if (!isHost) {
            console.log('[StagePage] Viewer: Received host draw move to', event.point);
            replayHostDrawMove(event);
          }
          break;

        case 'hostDrawEnd':
          if (!isHost) {
            console.log('[StagePage] Viewer: Received host draw end');
            replayHostDrawEnd(event);
          }
          break;

        case 'hostClearCanvas':
          if (!isHost) {
            console.log('[StagePage] Viewer: Received host clear canvas command');
            replayHostClear(event);
          }
          break;

        case 'hostZoomPan':
          if (!isHost) {
            console.log('[StagePage] Viewer: Received host zoom/pan command');
            replayHostZoomPan(event);
          }
          break;

        case 'send-content-to-all':
          console.log('[StagePage] Handling send-content-to-all event');
          // Only host should export and broadcast their canvas content
          if (isHost) {
            console.log('[StagePage] Host detected - exporting stage canvas content to share with all');
            const hostCanvasData = exportStageCanvasData()
            if (hostCanvasData && bus) {
              // Broadcast the host's canvas content to all clients
              bus.send({
                type: 'host-canvas-content',
                ...hostCanvasData,
                isFromHost: true,
                source: 'stage'
              })
              console.log('[StagePage] Host stage canvas content broadcasted to all clients')
            }
          } else {
            console.log('[StagePage] Non-host user - will wait for host canvas content to apply')
          }
          break

        case 'host-canvas-content':
          console.log('[StagePage] Received host canvas content')
          // Only apply if this is not the host and content is from stage (host doesn't overwrite their own canvas)
          if (!isHost && event.isFromHost && event.source === 'stage') {
            console.log('[StagePage] Applying host stage canvas content to overwrite current stage canvas')
            importStageCanvasData(event)
          } else {
            console.log('[StagePage] Ignoring host canvas content - either this is the host or content not from stage')
          }
          break

        default:
          console.log('[StagePage] Unhandled Live Share event type:', event.type);
      }
    };

    // Subscribe to Live Share events
    bus.on('received', handleLiveShareEvent);

    return () => {
      console.log('[StagePage] Cleaning up Live Share event listener');
      bus.off('received', handleLiveShareEvent);
    };
  }, [bus, liveShareLoading, isHost]);

  // Redraw grid when canvases are collected or grid configuration changes
  useEffect(() => {
    if (canvasesVisible && collectedCanvases.size > 0) {
      console.log('[StagePage] Redrawing canvas grid with', collectedCanvases.size, 'canvases, grid cols:', canvasGridCols);
      drawCanvasGrid();
    }
  }, [collectedCanvases, canvasesVisible, canvasGridCols]);

  // ---- Canvas grid drawing ----
  const drawCanvasGrid = () => {
    const canvas = canvasRef.current;
    const context = stageContextRef.current;
    if (!canvas || !context || collectedCanvases.size === 0) return;

    // Save current transformation state
    context.save();

    // Reset to identity matrix for drawing the grid at absolute positions
    context.setTransform(1, 0, 0, 1, 0, 0);

    const canvasArray = Array.from(collectedCanvases.values());
    const numCanvases = canvasArray.length;

    // Calculate grid dimensions based on configuration
    let cols, rows;
    if (canvasGridCols === 0) {
      // Auto mode - use square root calculation
      cols = Math.ceil(Math.sqrt(numCanvases));
      rows = Math.ceil(numCanvases / cols);
    } else {
      // Fixed columns mode
      cols = canvasGridCols;
      rows = Math.ceil(numCanvases / cols);
    }

    // Private canvases are 480x640 (3:4 aspect ratio)
    // We want to maintain this aspect ratio and scale appropriately
    const privateCanvasAspectRatio = 480 / 640; // 0.75 (width/height)

    const padding = 20;
    const nameHeight = 30;

    // Calculate available space
    const availableWidth = canvas.width - (cols + 1) * padding;
    const availableHeight = canvas.height - (rows + 1) * padding - nameHeight * rows;

    // Calculate cell dimensions to fit the grid while maintaining aspect ratio
    const maxCellWidth = availableWidth / cols;
    const maxCellHeight = availableHeight / rows;

    // Choose size based on aspect ratio constraint and apply user-defined resize ratio
    let cellWidth, cellHeight;
    if (maxCellWidth / maxCellHeight > privateCanvasAspectRatio) {
      // Height is the limiting factor
      cellHeight = maxCellHeight * canvasResizeRatio; // Use dynamic resize ratio
      cellWidth = cellHeight * privateCanvasAspectRatio;
    } else {
      // Width is the limiting factor
      cellWidth = maxCellWidth * canvasResizeRatio; // Use dynamic resize ratio
      cellHeight = cellWidth / privateCanvasAspectRatio;
    }

    console.log('[StagePage] Drawing grid:', {
      cols, rows, cellWidth, cellHeight, numCanvases,
      aspectRatio: privateCanvasAspectRatio,
      maxCellWidth, maxCellHeight,
      resizeRatio: canvasResizeRatio
    });

    canvasArray.forEach((canvasData, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;

      // Calculate positions with more spacing for smaller canvases
      const spacingX = cellWidth + padding;
      const spacingY = cellHeight + padding + nameHeight;

      // Center the grid horizontally
      const totalGridWidth = cols * cellWidth + (cols - 1) * padding;
      const gridStartX = (canvas.width - totalGridWidth) / 2;

      const x = gridStartX + col * spacingX;
      const y = padding + nameHeight + row * spacingY;

      // Draw user name
      context.fillStyle = '#333';
      context.font = '16px sans-serif';
      context.textAlign = 'center';
      context.fillText(canvasData.userName, x + cellWidth / 2, y - 10);

      // Draw canvas image
      const img = new Image();
      img.onload = () => {
        // Ensure we're still in identity matrix when image loads
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);

        // Draw with aspect ratio maintained
        const scale = Math.min(cellWidth / img.width, cellHeight / img.height);
        const drawWidth = img.width * scale;
        const drawHeight = img.height * scale;
        const drawX = x + (cellWidth - drawWidth) / 2;
        const drawY = y + (cellHeight - drawHeight) / 2;

        // Draw border
        context.strokeStyle = '#ddd';
        context.lineWidth = 2;
        context.strokeRect(x, y, cellWidth, cellHeight);

        // Draw image
        context.drawImage(img, drawX, drawY, drawWidth, drawHeight);

        context.restore();
      };
      img.src = canvasData.imageData;
    });

    // Restore the transformation state
    context.restore();
  };

  // ---- Stage canvas drawing functions ----
  const getCanvasPoint = (event: React.MouseEvent | React.TouchEvent): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    let clientX, clientY;
    if ('touches' in event && event.touches.length > 0) {
      clientX = event.touches[0].clientX;
      clientY = event.touches[0].clientY;
    } else {
      const mouseEvent = event as React.MouseEvent;
      clientX = mouseEvent.clientX;
      clientY = mouseEvent.clientY;
    }

    // Account for zoom and pan when converting to canvas coordinates
    const canvasX = ((clientX - rect.left) * scaleX - panOffset.x) / zoomLevel;
    const canvasY = ((clientY - rect.top) * scaleY - panOffset.y) / zoomLevel;

    return { x: canvasX, y: canvasY };
  };

  // Get screen point (for panning - doesn't need canvas coordinate transformation)
  const getScreenPoint = (event: React.MouseEvent): { x: number; y: number } => {
    return {
      x: event.clientX,
      y: event.clientY
    };
  };

  const startDrawing = (event: React.MouseEvent | React.TouchEvent) => {
    event.preventDefault();
    const context = stageContextRef.current;

    if (!context) return;

    // Only allow interaction if user is host
    if (!isHost) {
      console.log('[StagePage] Viewer: Drawing interaction blocked - user is not host');
      return;
    }

    // Check if this is a middle-click for panning (only for mouse events)
    if ('button' in event && event.button === 1) {
      // Middle-click drag => pan mode
      setIsPanning(true);
      const screenPoint = getScreenPoint(event as React.MouseEvent);
      setLastPanPoint(screenPoint);
      console.log('[StagePage] Host: Started panning at', screenPoint);
      return;
    }

    const point = getCanvasPoint(event);

    // Check if this is a right-click for erasing (only for mouse events)
    if ('button' in event && event.button === 2) {
      // Right-click drag => erase mode
      rightEraseRef.current = true;
      setIsDrawing(true);
      setLastPoint(point);

      // Apply current zoom/pan transformation
      applyTransformation();

      // Set erasing properties
      const lineWidth = 20; // Larger eraser size
      context.globalCompositeOperation = 'destination-out';
      context.lineWidth = lineWidth;
      context.beginPath();
      context.moveTo(point.x, point.y);

      // Broadcast to viewers
      broadcastHostDrawStart(point, true, undefined, lineWidth);

      console.log('[StagePage] Host: Started right-click erase at', point);
      return;
    }

    // Normal drawing (left-click or touch)
    setIsDrawing(true);
    setLastPoint(point);

    // Apply current zoom/pan transformation
    applyTransformation();

    // Set drawing properties
    const strokeStyle = '#ff0000'; // Red color for host drawing
    const lineWidth = 3;
    const globalAlpha = 0.8;

    context.globalCompositeOperation = 'source-over';
    context.strokeStyle = strokeStyle;
    context.lineWidth = lineWidth;
    context.globalAlpha = globalAlpha;

    context.beginPath();
    context.moveTo(point.x, point.y);

    // Broadcast to viewers
    broadcastHostDrawStart(point, false, strokeStyle, lineWidth, globalAlpha);

    console.log('[StagePage] Host: Started drawing at', point);
  };

  const draw = (event: React.MouseEvent | React.TouchEvent) => {
    event.preventDefault();

    // Only allow interaction if user is host
    if (!isHost) {
      return;
    }

    // Handle panning
    if (isPanning && lastPanPoint && 'button' in event) {
      const screenPoint = getScreenPoint(event as React.MouseEvent);
      const deltaX = screenPoint.x - lastPanPoint.x;
      const deltaY = screenPoint.y - lastPanPoint.y;

      const newPanOffset = {
        x: panOffset.x + deltaX,
        y: panOffset.y + deltaY
      };

      setPanOffset(newPanOffset);
      setLastPanPoint(screenPoint);

      // Broadcast zoom/pan changes to viewers
      broadcastHostZoomPan(zoomLevel, newPanOffset);

      console.log('[StagePage] Host: Panning by', { deltaX, deltaY });
      return;
    }

    // Handle drawing/erasing
    if (!isDrawing) {
      // Allow right-drag erase even if normal drawing isn't active
      if (!rightEraseRef.current) return;
    }

    const point = getCanvasPoint(event);
    const context = stageContextRef.current;

    if (!context) return;

    context.lineTo(point.x, point.y);
    context.stroke();
    setLastPoint(point);

    // Broadcast to viewers
    broadcastHostDrawMove(point);

    if (rightEraseRef.current) {
      console.log('[StagePage] Host: Erasing at', point);
    }
  };

  const stopDrawing = () => {
    // Only handle if user is host
    if (!isHost) {
      return;
    }

    const wasDrawing = isDrawing;
    const wasErasing = rightEraseRef.current;

    setIsDrawing(false);
    setIsPanning(false);
    setLastPoint(null);
    setLastPanPoint(null);

    const context = stageContextRef.current;
    if (context) {
      context.beginPath();

      // Reset composite mode after erase
      if (rightEraseRef.current) {
        context.globalCompositeOperation = 'source-over';
        rightEraseRef.current = false;
        console.log('[StagePage] Host: Stopped erasing, reset composite mode');
      }
    }

    // Broadcast to viewers if we were drawing/erasing
    if (wasDrawing) {
      broadcastHostDrawEnd(wasErasing);
      console.log('[StagePage] Host: Stopped drawing/erasing');
    }
  };

  // Handle mouse wheel for zooming
  const handleWheel = (event: React.WheelEvent) => {
    event.preventDefault();

    // Only allow interaction if user is host
    if (!isHost) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    // Zoom factor
    const zoomFactor = event.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.max(0.1, Math.min(5, zoomLevel * zoomFactor));

    // Calculate pan offset to zoom towards mouse position
    const zoomRatio = newZoom / zoomLevel;
    const newPanX = mouseX - (mouseX - panOffset.x) * zoomRatio;
    const newPanY = mouseY - (mouseY - panOffset.y) * zoomRatio;

    const newPanOffset = { x: newPanX, y: newPanY };

    setZoomLevel(newZoom);
    setPanOffset(newPanOffset);

    // Broadcast to viewers
    broadcastHostZoomPan(newZoom, newPanOffset);

    console.log('[StagePage] Host: Zoom changed to', newZoom, 'pan offset', newPanOffset);
  };

  // ---- Canvas control helpers ----
  const clearStageCanvas = () => {
    // Only allow if user is host
    if (!isHost) {
      console.log("[StagePage] Viewer: Clear operation blocked - user is not host");
      return;
    }

    const canvas = canvasRef.current;
    const context = stageContextRef.current;

    if (!canvas || !context) {
      console.error("[StagePage] Canvas or context not available for clearing");
      return;
    }

    try {
      console.log("[StagePage] Host: Clearing stage canvas completely...");

      // Clear everything with identity transformation
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);

      // Restore zoom/pan transformation
      applyTransformation();

      // Broadcast to viewers
      broadcastHostClear('all');

      // Note: We intentionally do NOT redraw the grid here
      // This clears everything including shared canvases and annotations
      // User can click "Share all canvases" again if they want to restore the grid

      console.log("[StagePage] ✅ Host: Stage canvas cleared completely (including shared canvases)");
    } catch (error) {
      console.error("[StagePage] ❌ Failed to clear stage canvas:", error);
    }
  };

  const clearAnnotationsOnly = () => {
    // Only allow if user is host
    if (!isHost) {
      console.log("[StagePage] Viewer: Clear annotations blocked - user is not host");
      return;
    }

    const canvas = canvasRef.current;
    const context = stageContextRef.current;

    if (!canvas || !context) {
      console.error("[StagePage] Canvas or context not available for clearing annotations");
      return;
    }

    try {
      console.log("[StagePage] Host: Clearing annotations only, preserving shared canvases...");

      // Clear everything with identity transformation
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);

      // Redraw the shared canvas grid if it was visible
      if (canvasesVisible && collectedCanvases.size > 0) {
        drawCanvasGrid();
      }

      // Restore zoom/pan transformation for future annotations
      applyTransformation();

      // Broadcast to viewers
      broadcastHostClear('annotations');

      console.log("[StagePage] ✅ Host: Annotations cleared, shared canvases preserved");
    } catch (error) {
      console.error("[StagePage] ❌ Failed to clear annotations:", error);
    }
  };

  const broadcastToggleEditing = async () => {
    if (!bus || !flags || !phase) {
      console.error("[StagePage] Live Share objects not available for toggle editing");
      return;
    }

    try {
      const newEditingState = !editingEnabled;
      console.log(`[StagePage] Broadcasting ${newEditingState ? 'enableCanvas' : 'disableCanvas'} event...`);

      // Send event
      const eventData = {
        type: newEditingState ? "enableCanvas" : "disableCanvas",
        enabled: newEditingState,
        ts: Date.now()
      };
      await bus.send(eventData);

      // Update flags and local state
      flags.set("editingEnabled", newEditingState);
      flags.set("lastAction", newEditingState ? "enableCanvas" : "disableCanvas");
      flags.set("lastActionAt", Date.now());
      setEditingEnabled(newEditingState);

      console.log(`[StagePage] ✅ ${newEditingState ? 'EnableCanvas' : 'DisableCanvas'} event broadcasted successfully`);
    } catch (error) {
      console.error("[StagePage] ❌ Failed to broadcast toggle editing:", error);
    }
  };

  const broadcastShareCanvases = async () => {
    if (!bus || !flags || !phase) {
      console.error("[StagePage] Live Share objects not available for share canvases");
      return;
    }

    try {
      console.log("[StagePage] Broadcasting shareCanvas event...");

      // Clear previous collected canvases
      setCollectedCanvases(new Map());

      // Send event to request canvas data from all participants
      const eventData = {
        type: "shareCanvas",
        requestId: Date.now().toString(),
        ts: Date.now()
      };
      await bus.send(eventData);

      // Update flags and local state
      flags.set("canvasesVisible", true);
      flags.set("lastAction", "shareCanvas");
      flags.set("lastActionAt", Date.now());
      setCanvasesVisible(true);

      console.log("[StagePage] ✅ ShareCanvas event broadcasted successfully");
    } catch (error) {
      console.error("[StagePage] ❌ Failed to broadcast share canvases:", error);
    }
  };

  // ---- Canvas export/import functions for send-content-to-all ----
  const exportStageCanvasData = () => {
    const canvas = canvasRef.current
    if (!canvas) {
      console.log('[StagePage] Cannot export stage canvas data - no canvas ref')
      return null
    }

    try {
      // Get canvas as base64 data URL
      const imageData = canvas.toDataURL('image/png')
      const canvasData = {
        imageData,
        width: canvas.width,
        height: canvas.height,
        userName: 'Host (Stage)',
        userId: 'host-stage',
        timestamp: Date.now()
      }

      console.log('[StagePage] Exported stage canvas data')
      return canvasData
    } catch (error) {
      console.error('[StagePage] Error exporting stage canvas data:', error)
      return null
    }
  }

  const importStageCanvasData = (canvasData: any) => {
    const canvas = canvasRef.current
    const context = stageContextRef.current

    if (!canvas || !context || !canvasData?.imageData) {
      console.log('[StagePage] Cannot import stage canvas data - missing canvas, context, or image data')
      return
    }

    console.log('[StagePage] Importing stage canvas data from:', canvasData.userName || 'Unknown User')

    try {
      // Create image from the data URL
      const img = new window.Image()
      img.onload = () => {
        // Clear the current canvas with identity transformation
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.clearRect(0, 0, canvas.width, canvas.height)

        // Draw white background
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, canvas.width, canvas.height)

        // Draw the imported image, scaling it to fit the current canvas size
        context.drawImage(img, 0, 0, canvas.width, canvas.height)

        // Restore the previous zoom/pan transformation
        applyTransformation()

        console.log('[StagePage] ✅ Stage canvas content successfully imported and applied')
      }

      img.onerror = (error) => {
        console.error('[StagePage] ❌ Failed to load imported stage image:', error)
      }

      img.src = canvasData.imageData
    } catch (error) {
      console.error('[StagePage] ❌ Error importing stage canvas data:', error)
    }
  }

  // ---- Render ----
  if (liveShareLoading || authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-2xl text-indigo-600 mb-4">
            {authLoading ? 'Detecting host permissions...' : 'Loading Live Share...'}
          </div>
          <div className="text-indigo-500">
            {authLoading ? 'Checking your role in this meeting' : 'Setting up real-time collaboration'}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-pink-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-2xl text-red-600 mb-4">Live Share Error</div>
          <div className="text-red-500">{error}</div>
        </div>
      </div>
    );
  }

  // Check if user is not a host - show access denied message
  if (!isHost) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 to-orange-100 flex items-center justify-center">
        <div className="text-center max-w-md mx-auto p-8">
          <div className="text-6xl mb-6">🚫</div>
          <div className="text-3xl text-orange-700 font-bold mb-4">Host Access Required</div>
          <div className="text-lg text-orange-600 mb-6">
            This dashboard is only available to the meeting organizer.
          </div>
          <div className="text-sm text-orange-500 bg-orange-50 px-4 py-3 rounded-lg border border-orange-200">
            <strong>Note:</strong> The organizer controls canvas collection and the shared review surface.
          </div>
        </div>
      </div>
    );
  }

  // Function to start the meeting stage
  const startMeetingStage = async () => {
    try {
      console.log('[StagePage] Starting meeting stage...');

      const baseUrl = import.meta.env.PROD
        ? PRODUCTION_APP_URL
        : window.location.origin;
      const stageUrl = `${baseUrl}/?page=stage`;

      console.log('[StagePage] Environment:', import.meta.env.PROD ? 'PRODUCTION' : 'DEVELOPMENT');
      console.log('[StagePage] Sharing stage URL:', stageUrl);

      // Share the stage page with all participants
      await meeting.shareAppContentToStage((error, result) => {
        if (error) {
          console.error('[StagePage] Failed to share app content to stage:', error);
          return;
        }
        console.log('[StagePage] ✅ Successfully shared app content to stage:', result);
      }, stageUrl);

    } catch (error) {
      console.error('[StagePage] ❌ Error starting meeting stage:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      {/* Start Stage Button - Always visible at the top */}

      <div className="flex justify-center mb-6">
        <button
          onClick={startMeetingStage}
          className="px-8 py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-bold rounded-xl shadow-lg transition-all duration-200 transform hover:scale-105"
        >
          Start Stage
        </button>
      </div>

      {/* Control Buttons at the top */}
      <div className="flex gap-4 mb-8">
        {isHost ? (
          // Host controls
          <>
            {canvasesVisible ? (
              // When shared canvases are visible, offer both clear options
              <>
                <button
                  onClick={clearAnnotationsOnly}
                  className="px-4 py-3 bg-orange-600 hover:bg-orange-700 text-white font-medium rounded-lg transition-colors text-sm"
                  title="Clear only host annotations, keep shared canvases"
                >
                  Clear Annotations
                </button>
                <button
                  onClick={clearStageCanvas}
                  className="px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors text-sm"
                  title="Clear everything including shared canvases"
                >
                  Clear Everything
                </button>
              </>
            ) : (
              // When no shared canvases, just show the regular clear button
              <button
                onClick={clearStageCanvas}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors"
              >
                Clear Canvas
              </button>
            )}

            <button
              onClick={broadcastToggleEditing}
              className={`px-6 py-3 font-medium rounded-lg transition-colors ${
                editingEnabled
                  ? "bg-orange-600 hover:bg-orange-700 text-white"
                  : "bg-green-600 hover:bg-green-700 text-white"
              }`}
            >
              {editingEnabled ? "Disable Editing" : "Enable Editing"}
            </button>

            <button
              onClick={broadcastShareCanvases}
              className={`px-6 py-3 font-medium rounded-lg transition-colors ${
                canvasesVisible
                  ? "bg-purple-600 hover:bg-purple-700 text-white"
                  : "bg-blue-600 hover:bg-blue-700 text-white"
              }`}
            >
              {canvasesVisible ? "Refresh Canvases" : "Share all canvases"}
            </button>
          </>
        ) : (
          // Viewer mode - show disabled buttons with explanatory text
          <div className="flex flex-col gap-2">
            <div className="flex gap-4">
              <button
                className="px-6 py-3 bg-gray-300 text-gray-500 font-medium rounded-lg cursor-not-allowed"
                disabled
                title="Only the host can use this control"
              >
                Clear Canvas
              </button>
              <button
                className="px-6 py-3 bg-gray-300 text-gray-500 font-medium rounded-lg cursor-not-allowed"
                disabled
                title="Only the host can use this control"
              >
                Toggle Editing
              </button>
              <button
                className="px-6 py-3 bg-gray-300 text-gray-500 font-medium rounded-lg cursor-not-allowed"
                disabled
                title="Only the host can use this control"
              >
                Share Canvases
              </button>
            </div>
            <div className="text-sm text-gray-600 bg-blue-50 px-3 py-2 rounded-lg border border-blue-200">
              👀 <strong>Viewer Mode:</strong> You can watch the host's actions in real-time, but only the host can control the stage.
            </div>
          </div>
        )}

        {/* Zoom Controls
        <div className="flex items-center gap-2 ml-4">
          <button
            onClick={() => {
              if (!isHost) return;
              const newZoom = Math.max(0.1, zoomLevel * 0.8);
              const newPanOffset = panOffset;
              setZoomLevel(newZoom);
              broadcastHostZoomPan(newZoom, newPanOffset);
            }}
            className={`px-3 py-2 rounded-lg transition-colors text-sm ${
              isHost
                ? "bg-gray-600 hover:bg-gray-700 text-white"
                : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
            title={isHost ? "Zoom Out" : "Host-only control"}
            disabled={!isHost}
          >
            −
          </button>
          <span className="text-sm font-medium text-gray-700 min-w-[60px] text-center">
            {Math.round(zoomLevel * 100)}%
          </span>
          <button
            onClick={() => {
              if (!isHost) return;
              const newZoom = Math.min(5, zoomLevel * 1.25);
              const newPanOffset = panOffset;
              setZoomLevel(newZoom);
              broadcastHostZoomPan(newZoom, newPanOffset);
            }}
            className={`px-3 py-2 rounded-lg transition-colors text-sm ${
              isHost
                ? "bg-gray-600 hover:bg-gray-700 text-white"
                : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
            title={isHost ? "Zoom In" : "Host-only control"}
            disabled={!isHost}
          >
            +
          </button>
          <button
            onClick={() => {
              if (!isHost) return;
              const newZoom = 1;
              const newPanOffset = { x: 0, y: 0 };
              setZoomLevel(newZoom);
              setPanOffset(newPanOffset);
              broadcastHostZoomPan(newZoom, newPanOffset);
            }}
            className={`px-3 py-2 rounded-lg transition-colors text-sm ${
              isHost
                ? "bg-gray-500 hover:bg-gray-600 text-white"
                : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
            title={isHost ? "Reset Zoom & Pan" : "Host-only control"}
            disabled={!isHost}
          >
            Reset
          </button>
        </div> */}

        {/* Grid Layout Controls - Only show when canvases are visible */}
        {canvasesVisible && (
          <div className="flex items-center gap-2 ml-4 border-l border-gray-300 pl-4">
            <span className="text-sm font-medium text-gray-700">Grid Layout:</span>
            <select
              value={canvasGridCols}
              onChange={(e) => {
                if (!isHost) return;
                const newCols = parseInt(e.target.value);
                setCanvasGridCols(newCols);
                // Trigger redraw
                if (canvasesVisible && collectedCanvases.size > 0) {
                  setTimeout(() => drawCanvasGrid(), 50);
                }
              }}
              className={`px-3 py-2 rounded-lg text-sm border ${
                isHost
                  ? "bg-white border-gray-300 text-gray-700 hover:border-gray-400"
                  : "bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed"
              }`}
              disabled={!isHost}
              title={isHost ? "Select grid layout" : "Host-only control"}
            >
              {GRID_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Canvas Resize Controls - Only show when canvases are visible */}
        {canvasesVisible && (
          <div className="flex items-center gap-2 ml-4 border-l border-gray-300 pl-4">
            <span className="text-sm font-medium text-gray-700">Canvas Size:</span>
            <button
              onClick={() => {
                if (!isHost) return;
                const newRatio = Math.max(0.2, canvasResizeRatio - 0.1);
                setCanvasResizeRatio(newRatio);
                // Trigger redraw
                if (canvasesVisible && collectedCanvases.size > 0) {
                  setTimeout(() => drawCanvasGrid(), 50);
                }
              }}
              className={`px-3 py-2 rounded-lg transition-colors text-sm ${
                isHost
                  ? "bg-orange-600 hover:bg-orange-700 text-white"
                  : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
              title={isHost ? "Make Canvases Smaller" : "Host-only control"}
              disabled={!isHost}
            >
              −
            </button>
            <span className="text-sm font-medium text-gray-700 min-w-[50px] text-center">
              {Math.round(canvasResizeRatio * 100)}%
            </span>
            <button
              onClick={() => {
                if (!isHost) return;
                const newRatio = Math.min(1.0, canvasResizeRatio + 0.1);
                setCanvasResizeRatio(newRatio);
                // Trigger redraw
                if (canvasesVisible && collectedCanvases.size > 0) {
                  setTimeout(() => drawCanvasGrid(), 50);
                }
              }}
              className={`px-3 py-2 rounded-lg transition-colors text-sm ${
                isHost
                  ? "bg-orange-600 hover:bg-orange-700 text-white"
                  : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
              title={isHost ? "Make Canvases Larger" : "Host-only control"}
              disabled={!isHost}
            >
              +
            </button>
            <button
              onClick={() => {
                if (!isHost) return;
                setCanvasResizeRatio(0.6); // Reset to default
                // Trigger redraw
                if (canvasesVisible && collectedCanvases.size > 0) {
                  setTimeout(() => drawCanvasGrid(), 50);
                }
              }}
              className={`px-3 py-2 rounded-lg transition-colors text-sm ${
                isHost
                  ? "bg-orange-500 hover:bg-orange-600 text-white"
                  : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
              title={isHost ? "Reset Canvas Size" : "Host-only control"}
              disabled={!isHost}
            >
              Reset
            </button>
          </div>
        )}
      </div>

        {/* Scrollable canvas container */}
        <div
          className="border border-gray-300 rounded-lg mx-auto overflow-auto bg-white"
          style={{
            maxWidth: '100%',
            maxHeight: '60vh', // Limit height to 60% of viewport
            backgroundColor: '#ffffff'
          }}
        >
          <canvas
            ref={canvasRef}
            width={1200} // Increased width to accommodate more content
            height={800}  // Increased height to accommodate more content
            className={`block ${isHost ? 'cursor-crosshair' : 'cursor-default'}`}
            onContextMenu={(e) => {
              // Suppress default context menu to allow right-drag erase (host only)
              if (isHost) {
                e.preventDefault();
              }
            }}
            onWheel={isHost ? handleWheel : undefined}
            onMouseDown={isHost ? startDrawing : undefined}
            onMouseMove={isHost ? draw : undefined}
            onMouseUp={isHost ? stopDrawing : undefined}
            onMouseLeave={isHost ? stopDrawing : undefined}
            onTouchStart={isHost ? startDrawing : undefined}
            onTouchMove={isHost ? draw : undefined}
            onTouchEnd={isHost ? stopDrawing : undefined}
            style={{
              touchAction: isHost ? 'none' : 'auto',
              backgroundColor: '#ffffff',
              // Ensure white background even in dark mode
              filter: 'none',
              // Force light appearance
              colorScheme: 'light',
              minWidth: '800px', // Minimum width to ensure canvas is always usable
              minHeight: '600px', // Minimum height to ensure canvas is always usable
              cursor: isHost
                ? (isPanning ? 'grabbing' : 'crosshair')
                : 'default',
              // Add slight transparency for viewers to indicate read-only mode
              opacity: isHost ? 1 : 0.95,
              // Add border color indication for viewers
              border: isHost ? '1px solid #ddd' : '2px solid #3b82f6'
            }}
          />
        </div>
      </div>
  );
};