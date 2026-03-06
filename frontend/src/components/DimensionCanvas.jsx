import { useState, useRef, useCallback, useEffect } from "react";

// ─── Constants ───
const ZONE_COLORS = {
  backyard: { bg: "rgba(76, 175, 80, 0.18)", stroke: "#4CAF50", label: "Backyard" },
  frontyard: { bg: "rgba(33, 150, 243, 0.18)", stroke: "#2196F3", label: "Front Yard" },
  left_side: { bg: "rgba(255, 152, 0, 0.18)", stroke: "#FF9800", label: "Left Side Yard" },
  right_side: { bg: "rgba(156, 39, 176, 0.18)", stroke: "#9C27B0", label: "Right Side Yard" },
  driveway: { bg: "rgba(121, 85, 72, 0.18)", stroke: "#795548", label: "Driveway" },
  patio: { bg: "rgba(255, 87, 34, 0.18)", stroke: "#FF5722", label: "Patio / Deck" },
  garden: { bg: "rgba(0, 150, 136, 0.18)", stroke: "#009688", label: "Garden Bed" },
  custom: { bg: "rgba(96, 125, 139, 0.18)", stroke: "#607D8B", label: "Custom Zone" },
};

const INITIAL_MEASUREMENTS = [];

// ─── Main App ───
export default function LandscapingTool({ project, onSave, onBack, onUploadImage }) {
  const [image, setImage] = useState(project?.image_url || null);
  const [imageDims, setImageDims] = useState({ w: project?.image_width || 0, h: project?.image_height || 0 });
  const [measurements, setMeasurements] = useState(project?.measurements || []);
  const [activeTool, setActiveTool] = useState("ruler"); // ruler | zone
  const [drawing, setDrawing] = useState(null);
  const [zones, setZones] = useState(project?.zones || []);
  const [activeZoneType, setActiveZoneType] = useState("backyard");
  const [drawingZone, setDrawingZone] = useState(null);
  const [selectedMeasurement, setSelectedMeasurement] = useState(null);
  const [selectedZone, setSelectedZone] = useState(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [showSummary, setShowSummary] = useState(false);
  const [scaleReference, setScaleReference] = useState(project?.scale_reference || null); // { pixelLength, realFeet }
  const [settingScale, setSettingScale] = useState(false);
  const [scaleDrawing, setScaleDrawing] = useState(null);
  const [hoverPoint, setHoverPoint] = useState(null);
  const [dragEndpoint, setDragEndpoint] = useState(null); // { measurementId, endpoint: 'start'|'end' }
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);

  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const fileInputRef = useRef(null);

  // ─── Save to cloud ───
  const handleSave = useCallback(async () => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave({
        measurements,
        zones,
        scale_reference: scaleReference,
        image_width: imageDims.w,
        image_height: imageDims.h,
      });
      setLastSaved(new Date());
    } catch (err) {
      console.error("Save failed:", err);
    } finally {
      setSaving(false);
    }
  }, [onSave, measurements, zones, scaleReference, imageDims]);

  // ─── Image Upload ───
  const handleImageUpload = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Upload to cloud if handler provided
    if (onUploadImage) {
      try {
        const url = await onUploadImage(file);
        const img = new Image();
        img.onload = () => {
          setImage(url);
          setImageDims({ w: img.width, h: img.height });
          setMeasurements([]);
          setZones([]);
          setScaleReference(null);
          setScale(1);
          setOffset({ x: 0, y: 0 });
        };
        img.src = url;
      } catch (err) {
        console.error("Upload failed:", err);
      }
      return;
    }

    // Local fallback
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        setImage(ev.target.result);
        setImageDims({ w: img.width, h: img.height });
        setMeasurements([]);
        setZones([]);
        setScaleReference(null);
        setScale(1);
        setOffset({ x: 0, y: 0 });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }, [onUploadImage]);

  // ─── Coordinate transforms ───
  const screenToCanvas = useCallback((clientX, clientY) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - offset.x) / scale,
      y: (clientY - rect.top - offset.y) / scale,
    };
  }, [scale, offset]);

  // ─── Pixel to feet conversion ───
  const pixelsToFeet = useCallback((px) => {
    if (!scaleReference || scaleReference.pixelLength === 0) return null;
    return (px / scaleReference.pixelLength) * scaleReference.realFeet;
  }, [scaleReference]);

  const getLineLength = (m) => Math.sqrt((m.x2 - m.x1) ** 2 + (m.y2 - m.y1) ** 2);

  // ─── Mouse handlers ───
  const handleMouseDown = useCallback((e) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
      return;
    }
    if (e.button !== 0) return;
    const pt = screenToCanvas(e.clientX, e.clientY);

    // Check for endpoint dragging on existing measurements
    if (activeTool === "ruler" && !settingScale) {
      for (const m of measurements) {
        const d1 = Math.sqrt((pt.x - m.x1) ** 2 + (pt.y - m.y1) ** 2);
        const d2 = Math.sqrt((pt.x - m.x2) ** 2 + (pt.y - m.y2) ** 2);
        const threshold = 8 / scale;
        if (d1 < threshold) {
          setDragEndpoint({ id: m.id, endpoint: "start" });
          return;
        }
        if (d2 < threshold) {
          setDragEndpoint({ id: m.id, endpoint: "end" });
          return;
        }
      }
    }

    if (settingScale) {
      setScaleDrawing({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      return;
    }

    if (activeTool === "ruler") {
      setDrawing({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    } else if (activeTool === "zone") {
      setDrawingZone({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, type: activeZoneType });
    }
  }, [activeTool, activeZoneType, screenToCanvas, settingScale, offset, measurements, scale]);

  const handleMouseMove = useCallback((e) => {
    if (isPanning) {
      setOffset({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
      return;
    }

    const pt = screenToCanvas(e.clientX, e.clientY);
    setHoverPoint(pt);

    if (dragEndpoint) {
      setMeasurements((prev) =>
        prev.map((m) => {
          if (m.id !== dragEndpoint.id) return m;
          if (dragEndpoint.endpoint === "start") return { ...m, x1: pt.x, y1: pt.y };
          return { ...m, x2: pt.x, y2: pt.y };
        })
      );
      return;
    }

    if (scaleDrawing) {
      setScaleDrawing((prev) => ({ ...prev, x2: pt.x, y2: pt.y }));
      return;
    }
    if (drawing) {
      // Snap to horizontal or vertical if close
      const dx = Math.abs(pt.x - drawing.x1);
      const dy = Math.abs(pt.y - drawing.y1);
      let nx = pt.x, ny = pt.y;
      if (e.shiftKey) {
        if (dx > dy) ny = drawing.y1;
        else nx = drawing.x1;
      }
      setDrawing((prev) => ({ ...prev, x2: nx, y2: ny }));
    }
    if (drawingZone) {
      setDrawingZone((prev) => ({ ...prev, x2: pt.x, y2: pt.y }));
    }
  }, [isPanning, panStart, drawing, drawingZone, screenToCanvas, scaleDrawing, dragEndpoint]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);

    if (dragEndpoint) {
      setDragEndpoint(null);
      return;
    }

    if (scaleDrawing) {
      const len = Math.sqrt((scaleDrawing.x2 - scaleDrawing.x1) ** 2 + (scaleDrawing.y2 - scaleDrawing.y1) ** 2);
      if (len > 5) {
        const realFeet = prompt("Enter the real-world length of this line (in feet):");
        if (realFeet && !isNaN(parseFloat(realFeet))) {
          setScaleReference({ pixelLength: len, realFeet: parseFloat(realFeet) });
        }
      }
      setScaleDrawing(null);
      setSettingScale(false);
      return;
    }

    if (drawing) {
      const len = Math.sqrt((drawing.x2 - drawing.x1) ** 2 + (drawing.y2 - drawing.y1) ** 2);
      if (len > 5) {
        const id = Date.now();
        const feetValue = pixelsToFeet(len);
        setMeasurements((prev) => [
          ...prev,
          {
            ...drawing,
            id,
            label: `Line ${prev.length + 1}`,
            feet: feetValue ? parseFloat(feetValue.toFixed(1)) : null,
            manualFeet: null,
          },
        ]);
        setSelectedMeasurement(id);
      }
      setDrawing(null);
    }
    if (drawingZone) {
      const w = Math.abs(drawingZone.x2 - drawingZone.x1);
      const h = Math.abs(drawingZone.y2 - drawingZone.y1);
      if (w > 5 && h > 5) {
        const id = Date.now();
        setZones((prev) => [
          ...prev,
          {
            x: Math.min(drawingZone.x1, drawingZone.x2),
            y: Math.min(drawingZone.y1, drawingZone.y2),
            w,
            h,
            type: drawingZone.type,
            id,
            label: ZONE_COLORS[drawingZone.type].label,
          },
        ]);
        setSelectedZone(id);
      }
      setDrawingZone(null);
    }
  }, [drawing, drawingZone, scaleDrawing, pixelsToFeet, dragEndpoint]);

  // ─── Wheel zoom ───
  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.min(Math.max(scale * delta, 0.2), 5);
    const rect = canvasRef.current.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    setOffset({
      x: cx - ((cx - offset.x) / scale) * newScale,
      y: cy - ((cy - offset.y) / scale) * newScale,
    });
    setScale(newScale);
  }, [scale, offset]);

  // ─── Delete handlers ───
  const deleteMeasurement = (id) => {
    setMeasurements((prev) => prev.filter((m) => m.id !== id));
    if (selectedMeasurement === id) setSelectedMeasurement(null);
  };

  const deleteZone = (id) => {
    setZones((prev) => prev.filter((z) => z.id !== id));
    if (selectedZone === id) setSelectedZone(null);
  };

  // ─── Update measurement ───
  const updateMeasurement = (id, updates) => {
    setMeasurements((prev) => prev.map((m) => (m.id === id ? { ...m, ...updates } : m)));
  };

  const updateZone = (id, updates) => {
    setZones((prev) => prev.map((z) => (z.id === id ? { ...z, ...updates } : z)));
  };

  const getFeet = (m) => m.manualFeet ?? m.feet ?? 0;

  // ─── Compute zone area ───
  const getZoneArea = useCallback((zone) => {
    // Find measurements that are roughly inside or intersect the zone
    // For simplicity, we calculate based on assigned width/height in feet
    return zone.widthFeet && zone.heightFeet ? zone.widthFeet * zone.heightFeet : null;
  }, []);

  // ─── Summary data ───
  const summaryData = zones.map((z) => {
    const area = z.widthFeet && z.heightFeet ? z.widthFeet * z.heightFeet : null;
    return { ...z, area };
  });

  const totalArea = summaryData.reduce((acc, z) => acc + (z.area || 0), 0);

  // ─── Render ───
  return (
    <div style={{
      display: "flex", flexDirection: "column", height: "100vh", width: "100vw",
      background: "#0f1117", color: "#e2e0db", fontFamily: "'IBM Plex Sans', 'Segoe UI', sans-serif",
      overflow: "hidden",
    }}>
      {/* ─── Top Bar ─── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "10px 20px", background: "#161822", borderBottom: "1px solid #2a2d3a",
        flexShrink: 0, gap: 12, flexWrap: "wrap", minHeight: 56,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {onBack && (
            <button onClick={onBack} style={{
              padding: "6px 10px", background: "none", border: "1px solid #3a3d4a",
              borderRadius: 6, color: "#888", cursor: "pointer", fontSize: 14,
            }}>←</button>
          )}
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: "linear-gradient(135deg, #4CAF50, #2E7D32)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 16, fontWeight: 700,
          }}>🌿</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-0.3px", color: "#fff" }}>
              {project?.name || "Yard Dimension Tool"}
            </div>
            <div style={{ fontSize: 11, color: "#6b7080", fontFamily: "'IBM Plex Mono', monospace" }}>
              {lastSaved ? `Saved ${lastSaved.toLocaleTimeString()}` : "Unsaved changes"}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {scaleReference && (
            <div style={{
              padding: "4px 10px", background: "#1e3a2a", border: "1px solid #2d5a3a",
              borderRadius: 6, fontSize: 11, color: "#6ec87a",
              fontFamily: "'IBM Plex Mono', monospace",
            }}>
              Scale: {scaleReference.realFeet}ft = {Math.round(scaleReference.pixelLength)}px
            </div>
          )}
          {onSave && (
            <button onClick={handleSave} disabled={saving} style={{
              padding: "6px 14px", background: saving ? "#333" : "#252838",
              border: "1px solid #3a3d4a",
              borderRadius: 6, color: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 600,
              opacity: saving ? 0.6 : 1,
            }}>
              {saving ? "💾 Saving..." : "💾 Save"}
            </button>
          )}
          <button onClick={() => setShowSummary(!showSummary)} style={{
            padding: "6px 14px", background: showSummary ? "#4CAF50" : "#252838",
            border: "1px solid " + (showSummary ? "#4CAF50" : "#3a3d4a"),
            borderRadius: 6, color: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 600,
          }}>
            📊 Summary
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* ─── Left Toolbar ─── */}
        <div style={{
          width: 260, background: "#161822", borderRight: "1px solid #2a2d3a",
          display: "flex", flexDirection: "column", overflow: "hidden", flexShrink: 0,
        }}>
          {/* Upload */}
          <div style={{ padding: "14px 16px", borderBottom: "1px solid #2a2d3a" }}>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload}
              style={{ display: "none" }} />
            <button onClick={() => fileInputRef.current?.click()} style={{
              width: "100%", padding: "10px 0", background: image ? "#252838" : "linear-gradient(135deg, #4CAF50, #2E7D32)",
              border: "1px solid " + (image ? "#3a3d4a" : "#4CAF50"),
              borderRadius: 8, color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600,
              transition: "all 0.2s",
            }}>
              {image ? "📷 Replace Image" : "📷 Upload Floor Plan"}
            </button>
          </div>

          {/* Tools */}
          <div style={{ padding: "12px 16px", borderBottom: "1px solid #2a2d3a" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#6b7080", textTransform: "uppercase", letterSpacing: "1.2px", marginBottom: 8 }}>
              Tools
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <ToolBtn icon="📏" label="Set Scale" active={settingScale}
                onClick={() => { setSettingScale(!settingScale); setActiveTool("ruler"); }}
                hint="Draw a known dimension" />
              <ToolBtn icon="📐" label="Ruler" active={activeTool === "ruler" && !settingScale}
                onClick={() => { setActiveTool("ruler"); setSettingScale(false); }} 
                hint="Shift = snap H/V" />
              <ToolBtn icon="⬜" label="Zone" active={activeTool === "zone"}
                onClick={() => { setActiveTool("zone"); setSettingScale(false); }}
                hint="Draw area zones" />
            </div>
          </div>

          {/* Zone Type Picker */}
          {activeTool === "zone" && (
            <div style={{ padding: "12px 16px", borderBottom: "1px solid #2a2d3a" }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#6b7080", textTransform: "uppercase", letterSpacing: "1.2px", marginBottom: 8 }}>
                Zone Type
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {Object.entries(ZONE_COLORS).map(([key, val]) => (
                  <button key={key} onClick={() => setActiveZoneType(key)} style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "6px 10px",
                    background: activeZoneType === key ? val.bg : "transparent",
                    border: "1px solid " + (activeZoneType === key ? val.stroke : "transparent"),
                    borderRadius: 6, color: activeZoneType === key ? val.stroke : "#888",
                    cursor: "pointer", fontSize: 12, textAlign: "left",
                  }}>
                    <span style={{
                      width: 12, height: 12, borderRadius: 3, background: val.stroke, flexShrink: 0,
                    }} />
                    {val.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Measurements List */}
          <div style={{ flex: 1, overflow: "auto", padding: "12px 16px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#6b7080", textTransform: "uppercase", letterSpacing: "1.2px", marginBottom: 8 }}>
              Measurements ({measurements.length})
            </div>
            {measurements.length === 0 && (
              <div style={{ fontSize: 12, color: "#4a4d5a", padding: "8px 0", lineHeight: 1.5 }}>
                {image ? "Draw lines on the plan to add measurements. Set scale first for auto-conversion." : "Upload a floor plan to get started."}
              </div>
            )}
            {measurements.map((m) => (
              <MeasurementCard key={m.id} m={m}
                selected={selectedMeasurement === m.id}
                onSelect={() => setSelectedMeasurement(m.id === selectedMeasurement ? null : m.id)}
                onDelete={() => deleteMeasurement(m.id)}
                onUpdate={(u) => updateMeasurement(m.id, u)}
                pixelsToFeet={pixelsToFeet}
              />
            ))}

            {/* Zones List */}
            {zones.length > 0 && (
              <>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#6b7080", textTransform: "uppercase", letterSpacing: "1.2px", marginBottom: 8, marginTop: 16 }}>
                  Zones ({zones.length})
                </div>
                {zones.map((z) => (
                  <ZoneCard key={z.id} z={z}
                    selected={selectedZone === z.id}
                    onSelect={() => setSelectedZone(z.id === selectedZone ? null : z.id)}
                    onDelete={() => deleteZone(z.id)}
                    onUpdate={(u) => updateZone(z.id, u)}
                    pixelsToFeet={pixelsToFeet}
                  />
                ))}
              </>
            )}
          </div>
        </div>

        {/* ─── Canvas Area ─── */}
        <div ref={containerRef} style={{ flex: 1, position: "relative", overflow: "hidden", background: "#0c0e14" }}>
          {!image ? (
            <div style={{
              position: "absolute", inset: 0, display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 16,
            }}>
              <div style={{
                width: 120, height: 120, borderRadius: 24,
                background: "linear-gradient(135deg, #1a2a1e, #0f1117)",
                border: "2px dashed #2d5a3a", display: "flex", alignItems: "center",
                justifyContent: "center", fontSize: 48,
              }}>🏡</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#fff" }}>Upload Your Floor Plan</div>
              <div style={{ fontSize: 13, color: "#6b7080", textAlign: "center", maxWidth: 340, lineHeight: 1.6 }}>
                Upload an image of your floor plan or site survey, then use the ruler and zone tools to mark dimensions for your landscaping designer.
              </div>
              <button onClick={() => fileInputRef.current?.click()} style={{
                padding: "12px 28px", background: "linear-gradient(135deg, #4CAF50, #2E7D32)",
                border: "none", borderRadius: 10, color: "#fff", cursor: "pointer",
                fontSize: 14, fontWeight: 700, marginTop: 8,
              }}>
                Choose Image
              </button>
            </div>
          ) : (
            <div
              ref={canvasRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={() => { setIsPanning(false); setHoverPoint(null); }}
              onWheel={handleWheel}
              style={{
                width: "100%", height: "100%",
                cursor: settingScale ? "crosshair" : activeTool === "ruler" ? "crosshair" : activeTool === "zone" ? "crosshair" : "grab",
                userSelect: "none",
              }}
            >
              <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
                <g transform={`translate(${offset.x}, ${offset.y}) scale(${scale})`}>
                  {/* Image */}
                  <image href={image} x={0} y={0} width={imageDims.w} height={imageDims.h} />

                  {/* Zones */}
                  {zones.map((z) => {
                    const zc = ZONE_COLORS[z.type] || ZONE_COLORS.custom;
                    const isSel = selectedZone === z.id;
                    return (
                      <g key={z.id} onClick={(e) => { e.stopPropagation(); setSelectedZone(z.id); }}>
                        <rect x={z.x} y={z.y} width={z.w} height={z.h}
                          fill={zc.bg} stroke={zc.stroke}
                          strokeWidth={isSel ? 3 / scale : 2 / scale}
                          strokeDasharray={isSel ? "none" : `${6 / scale}`}
                          rx={4 / scale} />
                        <text x={z.x + z.w / 2} y={z.y + z.h / 2}
                          textAnchor="middle" dominantBaseline="middle"
                          fill={zc.stroke} fontSize={13 / scale} fontWeight="700"
                          fontFamily="'IBM Plex Sans', sans-serif" opacity={0.9}>
                          {z.label}
                        </text>
                        {z.widthFeet && z.heightFeet && (
                          <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 16 / scale}
                            textAnchor="middle" dominantBaseline="middle"
                            fill={zc.stroke} fontSize={11 / scale} fontWeight="600"
                            fontFamily="'IBM Plex Mono', monospace" opacity={0.75}>
                            {z.widthFeet}' × {z.heightFeet}' = {(z.widthFeet * z.heightFeet).toLocaleString()} sqft
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Drawing zone preview */}
                  {drawingZone && (
                    <rect
                      x={Math.min(drawingZone.x1, drawingZone.x2)}
                      y={Math.min(drawingZone.y1, drawingZone.y2)}
                      width={Math.abs(drawingZone.x2 - drawingZone.x1)}
                      height={Math.abs(drawingZone.y2 - drawingZone.y1)}
                      fill={ZONE_COLORS[drawingZone.type].bg}
                      stroke={ZONE_COLORS[drawingZone.type].stroke}
                      strokeWidth={2 / scale} strokeDasharray={`${4 / scale}`}
                      rx={4 / scale}
                    />
                  )}

                  {/* Measurements */}
                  {measurements.map((m) => {
                    const isSel = selectedMeasurement === m.id;
                    const feet = getFeet(m);
                    const midX = (m.x1 + m.x2) / 2;
                    const midY = (m.y1 + m.y2) / 2;
                    const angle = Math.atan2(m.y2 - m.y1, m.x2 - m.x1) * (180 / Math.PI);
                    const displayAngle = (angle > 90 || angle < -90) ? angle + 180 : angle;

                    return (
                      <g key={m.id} onClick={(e) => { e.stopPropagation(); setSelectedMeasurement(m.id); }}
                        style={{ cursor: "pointer" }}>
                        {/* Line */}
                        <line x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}
                          stroke={isSel ? "#FFD740" : "#FF5252"}
                          strokeWidth={(isSel ? 2.5 : 1.8) / scale}
                        />
                        {/* Endpoints */}
                        <circle cx={m.x1} cy={m.y1} r={4 / scale}
                          fill={isSel ? "#FFD740" : "#FF5252"} stroke="#000" strokeWidth={1 / scale} />
                        <circle cx={m.x2} cy={m.y2} r={4 / scale}
                          fill={isSel ? "#FFD740" : "#FF5252"} stroke="#000" strokeWidth={1 / scale} />
                        {/* Tick marks */}
                        {(() => {
                          const dx = m.x2 - m.x1, dy = m.y2 - m.y1;
                          const len = Math.sqrt(dx * dx + dy * dy);
                          if (len === 0) return null;
                          const nx = -dy / len, ny = dx / len;
                          const t = 6 / scale;
                          return (
                            <>
                              <line x1={m.x1 - nx * t} y1={m.y1 - ny * t} x2={m.x1 + nx * t} y2={m.y1 + ny * t}
                                stroke={isSel ? "#FFD740" : "#FF5252"} strokeWidth={1.5 / scale} />
                              <line x1={m.x2 - nx * t} y1={m.y2 - ny * t} x2={m.x2 + nx * t} y2={m.y2 + ny * t}
                                stroke={isSel ? "#FFD740" : "#FF5252"} strokeWidth={1.5 / scale} />
                            </>
                          );
                        })()}
                        {/* Label */}
                        <g transform={`translate(${midX}, ${midY}) rotate(${displayAngle})`}>
                          <rect x={-32 / scale * scale} y={-18 / scale * scale}
                            width={64 / scale * scale} height={20 / scale * scale}
                            rx={4 / scale * scale}
                            fill={isSel ? "#FFD740" : "rgba(30,30,40,0.92)"}
                            stroke={isSel ? "#FFD740" : "#FF5252"}
                            strokeWidth={1 / scale}
                          />
                          <text x={0} y={-5 / scale * scale}
                            textAnchor="middle" dominantBaseline="middle"
                            fill={isSel ? "#000" : "#fff"}
                            fontSize={11 / scale * scale} fontWeight="700"
                            fontFamily="'IBM Plex Mono', monospace">
                            {feet ? `${feet}'` : `${Math.round(getLineLength(m))}px`}
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* Drawing preview */}
                  {drawing && (
                    <line x1={drawing.x1} y1={drawing.y1} x2={drawing.x2} y2={drawing.y2}
                      stroke="#FFD740" strokeWidth={2 / scale} strokeDasharray={`${4 / scale}`} />
                  )}

                  {/* Scale drawing preview */}
                  {scaleDrawing && (
                    <g>
                      <line x1={scaleDrawing.x1} y1={scaleDrawing.y1} x2={scaleDrawing.x2} y2={scaleDrawing.y2}
                        stroke="#00E676" strokeWidth={2.5 / scale} strokeDasharray={`${6 / scale}`} />
                      <circle cx={scaleDrawing.x1} cy={scaleDrawing.y1} r={5 / scale} fill="#00E676" />
                      <circle cx={scaleDrawing.x2} cy={scaleDrawing.y2} r={5 / scale} fill="#00E676" />
                    </g>
                  )}
                </g>
              </svg>

              {/* Scale setting banner */}
              {settingScale && (
                <div style={{
                  position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)",
                  padding: "8px 20px", background: "rgba(0,230,118,0.15)",
                  border: "1px solid #00E676", borderRadius: 8, color: "#00E676",
                  fontSize: 13, fontWeight: 600, pointerEvents: "none",
                  backdropFilter: "blur(8px)",
                }}>
                  🟢 Draw a line along a known dimension, then enter its real length
                </div>
              )}

              {/* Zoom controls */}
              <div style={{
                position: "absolute", bottom: 16, right: 16,
                display: "flex", gap: 4, background: "#1a1d28", borderRadius: 8,
                border: "1px solid #2a2d3a", overflow: "hidden",
              }}>
                <button onClick={() => setScale(Math.min(scale * 1.2, 5))} style={zoomBtnStyle}>+</button>
                <div style={{ padding: "6px 10px", fontSize: 11, color: "#888", fontFamily: "'IBM Plex Mono', monospace", display: "flex", alignItems: "center" }}>
                  {Math.round(scale * 100)}%
                </div>
                <button onClick={() => setScale(Math.max(scale * 0.8, 0.2))} style={zoomBtnStyle}>−</button>
                <button onClick={() => { setScale(1); setOffset({ x: 0, y: 0 }); }} style={zoomBtnStyle}>⌂</button>
              </div>
            </div>
          )}

          {/* ─── Summary Panel ─── */}
          {showSummary && (
            <div style={{
              position: "absolute", top: 0, right: 0, width: 340, height: "100%",
              background: "rgba(22,24,34,0.97)", borderLeft: "1px solid #2a2d3a",
              overflow: "auto", backdropFilter: "blur(12px)",
            }}>
              <div style={{ padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                  <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: "#fff" }}>📊 Yard Summary</h2>
                  <button onClick={() => setShowSummary(false)} style={{
                    background: "none", border: "none", color: "#666", cursor: "pointer", fontSize: 18,
                  }}>✕</button>
                </div>

                {/* Measurements summary */}
                <div style={{ marginBottom: 20 }}>
                  <h3 style={{ fontSize: 11, fontWeight: 700, color: "#6b7080", textTransform: "uppercase", letterSpacing: "1.2px", marginBottom: 10 }}>
                    Dimensions
                  </h3>
                  {measurements.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#4a4d5a" }}>No measurements yet</div>
                  ) : (
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #2a2d3a" }}>
                          <th style={{ textAlign: "left", padding: "6px 0", color: "#6b7080", fontWeight: 600 }}>Label</th>
                          <th style={{ textAlign: "right", padding: "6px 0", color: "#6b7080", fontWeight: 600 }}>Length</th>
                        </tr>
                      </thead>
                      <tbody>
                        {measurements.map((m) => (
                          <tr key={m.id} style={{ borderBottom: "1px solid #1e2030" }}>
                            <td style={{ padding: "6px 0", color: "#ccc" }}>{m.label}</td>
                            <td style={{ padding: "6px 0", textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", color: "#FFD740", fontWeight: 600 }}>
                              {getFeet(m) ? `${getFeet(m)}'` : `${Math.round(getLineLength(m))}px`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Zones summary */}
                <div style={{ marginBottom: 20 }}>
                  <h3 style={{ fontSize: 11, fontWeight: 700, color: "#6b7080", textTransform: "uppercase", letterSpacing: "1.2px", marginBottom: 10 }}>
                    Zones & Areas
                  </h3>
                  {zones.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#4a4d5a" }}>No zones defined yet</div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {summaryData.map((z) => {
                        const zc = ZONE_COLORS[z.type] || ZONE_COLORS.custom;
                        return (
                          <div key={z.id} style={{
                            padding: "10px 12px", background: zc.bg,
                            border: "1px solid " + zc.stroke + "44",
                            borderRadius: 8,
                          }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span style={{ fontWeight: 700, color: zc.stroke, fontSize: 13 }}>{z.label}</span>
                              {z.area && (
                                <span style={{
                                  fontFamily: "'IBM Plex Mono', monospace", fontWeight: 700,
                                  color: "#fff", fontSize: 13,
                                }}>
                                  {z.area.toLocaleString()} sqft
                                </span>
                              )}
                            </div>
                            {z.widthFeet && z.heightFeet && (
                              <div style={{ fontSize: 11, color: "#888", marginTop: 4, fontFamily: "'IBM Plex Mono', monospace" }}>
                                {z.widthFeet}' × {z.heightFeet}'
                              </div>
                            )}
                            {!z.widthFeet && (
                              <div style={{ fontSize: 11, color: "#666", marginTop: 4 }}>
                                Enter width & height in zone panel
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Total */}
                {totalArea > 0 && (
                  <div style={{
                    padding: "14px 16px", background: "linear-gradient(135deg, #1a2a1e, #162216)",
                    border: "1px solid #2d5a3a", borderRadius: 10, marginBottom: 16,
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#6ec87a", textTransform: "uppercase", letterSpacing: "1.2px" }}>
                      Total Landscaping Area
                    </div>
                    <div style={{ fontSize: 28, fontWeight: 700, color: "#fff", fontFamily: "'IBM Plex Mono', monospace", marginTop: 4 }}>
                      {totalArea.toLocaleString()} <span style={{ fontSize: 14, color: "#6ec87a" }}>sqft</span>
                    </div>
                  </div>
                )}

                {/* Tips */}
                <div style={{
                  padding: "12px 14px", background: "#1a1d28", border: "1px solid #2a2d3a",
                  borderRadius: 8, fontSize: 12, color: "#6b7080", lineHeight: 1.6,
                }}>
                  <strong style={{ color: "#888" }}>Tips:</strong><br />
                  • Set scale first using a known dimension<br />
                  • Hold Shift while drawing rulers for straight H/V lines<br />
                  • Drag ruler endpoints to reposition<br />
                  • Alt+Click or middle-click to pan<br />
                  • Scroll to zoom in/out<br />
                  • Enter manual feet values for precision
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Sub Components ───

function ToolBtn({ icon, label, active, onClick, hint }) {
  return (
    <button onClick={onClick} style={{
      display: "flex", alignItems: "center", gap: 8, padding: "8px 10px",
      background: active ? "rgba(76,175,80,0.15)" : "transparent",
      border: "1px solid " + (active ? "#4CAF50" : "transparent"),
      borderRadius: 6, color: active ? "#4CAF50" : "#888",
      cursor: "pointer", fontSize: 12, fontWeight: active ? 700 : 500, textAlign: "left",
      width: "100%", transition: "all 0.15s",
    }}>
      <span style={{ fontSize: 15 }}>{icon}</span>
      <div>
        <div>{label}</div>
        {hint && <div style={{ fontSize: 9, color: "#555", marginTop: 1 }}>{hint}</div>}
      </div>
    </button>
  );
}

function MeasurementCard({ m, selected, onSelect, onDelete, onUpdate, pixelsToFeet }) {
  const len = Math.sqrt((m.x2 - m.x1) ** 2 + (m.y2 - m.y1) ** 2);
  const autoFeet = pixelsToFeet ? pixelsToFeet(len) : null;
  const displayFeet = m.manualFeet ?? m.feet ?? (autoFeet ? parseFloat(autoFeet.toFixed(1)) : null);

  return (
    <div onClick={onSelect} style={{
      padding: "8px 10px", marginBottom: 4,
      background: selected ? "rgba(255,215,64,0.08)" : "#1a1d28",
      border: "1px solid " + (selected ? "#FFD740" : "#252838"),
      borderRadius: 8, cursor: "pointer", transition: "all 0.15s",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <input
          value={m.label}
          onChange={(e) => onUpdate({ label: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: "none", border: "none", color: selected ? "#FFD740" : "#ccc",
            fontWeight: 600, fontSize: 12, padding: 0, width: 120, outline: "none",
            fontFamily: "inherit",
          }}
        />
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} style={{
          background: "none", border: "none", color: "#555", cursor: "pointer", fontSize: 13,
          padding: "2px 4px",
        }}>✕</button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
        <span style={{ fontSize: 10, color: "#555" }}>ft:</span>
        <input
          type="number"
          value={displayFeet ?? ""}
          placeholder="enter feet"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const val = e.target.value === "" ? null : parseFloat(e.target.value);
            onUpdate({ manualFeet: val });
          }}
          style={{
            background: "#0f1117", border: "1px solid #2a2d3a", borderRadius: 4,
            color: "#FFD740", fontSize: 12, padding: "3px 6px", width: 70, outline: "none",
            fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600,
          }}
        />
        <span style={{ fontSize: 10, color: "#444", fontFamily: "'IBM Plex Mono', monospace" }}>
          ({Math.round(len)}px)
        </span>
      </div>
    </div>
  );
}

function ZoneCard({ z, selected, onSelect, onDelete, onUpdate, pixelsToFeet }) {
  const zc = ZONE_COLORS[z.type] || ZONE_COLORS.custom;
  const area = z.widthFeet && z.heightFeet ? z.widthFeet * z.heightFeet : null;

  return (
    <div onClick={onSelect} style={{
      padding: "8px 10px", marginBottom: 4,
      background: selected ? zc.bg : "#1a1d28",
      border: "1px solid " + (selected ? zc.stroke : "#252838"),
      borderRadius: 8, cursor: "pointer", transition: "all 0.15s",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: zc.stroke, flexShrink: 0 }} />
          <input
            value={z.label}
            onChange={(e) => onUpdate({ label: e.target.value })}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "none", border: "none", color: selected ? zc.stroke : "#ccc",
              fontWeight: 600, fontSize: 12, padding: 0, width: 100, outline: "none",
              fontFamily: "inherit",
            }}
          />
        </div>
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} style={{
          background: "none", border: "none", color: "#555", cursor: "pointer", fontSize: 13,
          padding: "2px 4px",
        }}>✕</button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: 10, color: "#555" }}>W:</span>
        <input type="number" value={z.widthFeet ?? ""} placeholder="ft"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onUpdate({ widthFeet: e.target.value === "" ? null : parseFloat(e.target.value) })}
          style={zoneInputStyle(zc.stroke)} />
        <span style={{ fontSize: 10, color: "#555" }}>H:</span>
        <input type="number" value={z.heightFeet ?? ""} placeholder="ft"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onUpdate({ heightFeet: e.target.value === "" ? null : parseFloat(e.target.value) })}
          style={zoneInputStyle(zc.stroke)} />
      </div>
      {area && (
        <div style={{
          marginTop: 6, fontSize: 12, fontWeight: 700,
          color: zc.stroke, fontFamily: "'IBM Plex Mono', monospace",
        }}>
          {area.toLocaleString()} sqft
        </div>
      )}
    </div>
  );
}

// ─── Styles ───
const zoomBtnStyle = {
  padding: "6px 12px", background: "none", border: "none", color: "#888",
  cursor: "pointer", fontSize: 16, fontWeight: 700,
};

function zoneInputStyle(accentColor) {
  return {
    background: "#0f1117", border: "1px solid #2a2d3a", borderRadius: 4,
    color: accentColor, fontSize: 12, padding: "3px 6px", width: 52, outline: "none",
    fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600,
  };
}
