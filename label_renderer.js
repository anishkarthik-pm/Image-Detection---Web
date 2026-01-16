/**
 * Label Renderer
 * Renders bounding boxes and labels on canvas overlay
 * Format: [Object Name] – [Confidence %] – ID:XX
 */

class LabelRenderer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');

        // Color palette for different object classes
        this.colors = {
            'apple': '#ff4444',
            'banana': '#ffcc00',
            'tomato': '#ff6644',
            'onion': '#cc88ff',
            'potato': '#aa6644'
        };

        // Default color for unknown classes
        this.defaultColor = '#00ff88';

        // Rendering configuration
        this.config = {
            lineWidth: 3,
            fontSize: 14,
            fontFamily: 'Arial, sans-serif',
            shadowBlur: 4,
            shadowColor: 'rgba(0, 0, 0, 0.8)',
            labelPadding: 8,
            cornerRadius: 4
        };

        // Performance optimization
        this.lastRenderTime = 0;
        this.minRenderInterval = 16; // ~60 FPS max
    }

    /**
     * Resizes canvas to match video dimensions
     * @param {number} width - Canvas width
     * @param {number} height - Canvas height
     */
    resize(width, height) {
        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
            console.log(`Canvas resized to ${width}x${height}`);
        }
    }

    /**
     * Renders all tracked objects on canvas
     * @param {Array} trackedObjects - Array of TrackedObject instances
     * @param {Object} options - Rendering options
     */
    render(trackedObjects, options = {}) {
        // Throttle rendering for performance
        const now = performance.now();
        if (now - this.lastRenderTime < this.minRenderInterval) {
            return;
        }
        this.lastRenderTime = now;

        // Clear canvas
        this.clear();

        // Render each tracked object
        for (const obj of trackedObjects) {
            this.drawObject(obj, options);
        }
    }

    /**
     * Draws a single tracked object (box + label)
     * @param {TrackedObject} obj - Tracked object to draw
     * @param {Object} options - Drawing options
     */
    drawObject(obj, options = {}) {
        const color = this.getColorForClass(obj.className);

        // Draw bounding box
        this.drawBoundingBox(obj.bbox, color, options);

        // Draw label
        this.drawLabel(obj, color, options);

        // Optional: Draw additional info (velocity arrow, etc.)
        if (options.showVelocity && obj.velocity) {
            this.drawVelocityArrow(obj, color);
        }
    }

    /**
     * Draws bounding box rectangle
     * @param {Object} bbox - Bounding box {x, y, width, height}
     * @param {string} color - Box color
     * @param {Object} options - Drawing options
     */
    drawBoundingBox(bbox, color, options = {}) {
        const lineWidth = options.lineWidth || this.config.lineWidth;

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.shadowBlur = this.config.shadowBlur;
        this.ctx.shadowColor = this.config.shadowColor;

        // Draw rectangle
        this.ctx.strokeRect(
            bbox.x,
            bbox.y,
            bbox.width,
            bbox.height
        );

        // Reset shadow
        this.ctx.shadowBlur = 0;

        // Optional: Draw corner accents for better visibility
        if (options.showCorners !== false) {
            this.drawCornerAccents(bbox, color);
        }
    }

    /**
     * Draws corner accents on bounding box
     * @param {Object} bbox - Bounding box
     * @param {string} color - Color
     */
    drawCornerAccents(bbox, color) {
        const accentLength = 15;
        const accentWidth = 3;

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = accentWidth;

        const corners = [
            { x: bbox.x, y: bbox.y },                                   // Top-left
            { x: bbox.x + bbox.width, y: bbox.y },                      // Top-right
            { x: bbox.x, y: bbox.y + bbox.height },                     // Bottom-left
            { x: bbox.x + bbox.width, y: bbox.y + bbox.height }         // Bottom-right
        ];

        corners.forEach((corner, i) => {
            const isRight = i % 2 === 1;
            const isBottom = i >= 2;

            // Horizontal line
            this.ctx.beginPath();
            this.ctx.moveTo(corner.x, corner.y);
            this.ctx.lineTo(
                corner.x + (isRight ? -accentLength : accentLength),
                corner.y
            );
            this.ctx.stroke();

            // Vertical line
            this.ctx.beginPath();
            this.ctx.moveTo(corner.x, corner.y);
            this.ctx.lineTo(
                corner.x,
                corner.y + (isBottom ? -accentLength : accentLength)
            );
            this.ctx.stroke();
        });
    }

    /**
     * Draws label with object information
     * Format: [Object Name] – [Confidence %] – ID:XX
     * @param {TrackedObject} obj - Tracked object
     * @param {string} color - Label color
     * @param {Object} options - Drawing options
     */
    drawLabel(obj, color, options = {}) {
        const fontSize = options.fontSize || this.config.fontSize;
        const font = `${fontSize}px ${this.config.fontFamily}`;

        // Format label text
        const confidencePercent = (obj.score * 100).toFixed(1);
        const idStr = String(obj.id).padStart(2, '0');
        const labelText = `${obj.className} – ${confidencePercent}% – ID:${idStr}`;

        // Measure text
        this.ctx.font = font;
        const textMetrics = this.ctx.measureText(labelText);
        const textWidth = textMetrics.width;
        const textHeight = fontSize;

        // Calculate label position (above box, or below if no room)
        const padding = this.config.labelPadding;
        const labelHeight = textHeight + padding;
        const labelWidth = textWidth + padding * 2;

        let labelX = obj.bbox.x;
        let labelY = obj.bbox.y - labelHeight;

        // If label goes off top of canvas, place it below the box
        if (labelY < 0) {
            labelY = obj.bbox.y + obj.bbox.height;
        }

        // If label goes off left of canvas, adjust
        if (labelX < 0) {
            labelX = 0;
        }

        // If label goes off right of canvas, adjust
        if (labelX + labelWidth > this.canvas.width) {
            labelX = this.canvas.width - labelWidth;
        }

        // Draw label background with rounded corners
        this.ctx.fillStyle = color;
        this.ctx.shadowBlur = this.config.shadowBlur;
        this.ctx.shadowColor = this.config.shadowColor;

        this.roundRect(
            labelX,
            labelY,
            labelWidth,
            labelHeight,
            this.config.cornerRadius
        );

        this.ctx.fill();

        // Reset shadow
        this.ctx.shadowBlur = 0;

        // Draw text
        this.ctx.fillStyle = '#000000'; // Black text for better contrast
        this.ctx.font = font;
        this.ctx.textBaseline = 'top';
        this.ctx.fillText(
            labelText,
            labelX + padding,
            labelY + padding / 2
        );
    }

    /**
     * Draws velocity arrow showing object movement direction
     * @param {TrackedObject} obj - Tracked object
     * @param {string} color - Arrow color
     */
    drawVelocityArrow(obj, color) {
        const centroid = obj.getCentroid();
        const velocity = obj.velocity;

        // Only draw if there's significant movement
        const speed = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y);
        if (speed < 2) return;

        // Scale velocity for visibility
        const scale = 3;
        const endX = centroid.x + velocity.x * scale;
        const endY = centroid.y + velocity.y * scale;

        // Draw arrow
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([5, 5]);

        this.ctx.beginPath();
        this.ctx.moveTo(centroid.x, centroid.y);
        this.ctx.lineTo(endX, endY);
        this.ctx.stroke();

        // Reset line dash
        this.ctx.setLineDash([]);

        // Draw arrowhead
        const arrowSize = 10;
        const angle = Math.atan2(velocity.y, velocity.x);

        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.moveTo(endX, endY);
        this.ctx.lineTo(
            endX - arrowSize * Math.cos(angle - Math.PI / 6),
            endY - arrowSize * Math.sin(angle - Math.PI / 6)
        );
        this.ctx.lineTo(
            endX - arrowSize * Math.cos(angle + Math.PI / 6),
            endY - arrowSize * Math.sin(angle + Math.PI / 6)
        );
        this.ctx.closePath();
        this.ctx.fill();
    }

    /**
     * Draws rounded rectangle
     * @param {number} x - X coordinate
     * @param {number} y - Y coordinate
     * @param {number} width - Width
     * @param {number} height - Height
     * @param {number} radius - Corner radius
     */
    roundRect(x, y, width, height, radius) {
        this.ctx.beginPath();
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
        this.ctx.closePath();
    }

    /**
     * Gets color for object class
     * @param {string} className - Object class name
     * @returns {string} Color hex code
     */
    getColorForClass(className) {
        return this.colors[className] || this.defaultColor;
    }

    /**
     * Sets custom color for a class
     * @param {string} className - Class name
     * @param {string} color - Color hex code
     */
    setClassColor(className, color) {
        this.colors[className] = color;
    }

    /**
     * Clears the canvas
     */
    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    /**
     * Draws FPS counter on canvas
     * @param {number} fps - Current FPS
     */
    drawFPS(fps) {
        const text = `${fps.toFixed(1)} FPS`;
        const x = this.canvas.width - 100;
        const y = 30;

        this.ctx.font = '16px monospace';
        this.ctx.fillStyle = '#00ff88';
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 3;
        this.ctx.strokeText(text, x, y);
        this.ctx.fillText(text, x, y);
    }

    /**
     * Draws detection statistics on canvas
     * @param {Object} stats - Statistics object
     */
    drawStats(stats) {
        const lines = [
            `Active: ${stats.activeCount}`,
            `Total: ${stats.totalCount}`,
            `FPS: ${stats.fps?.toFixed(1) || '0'}`
        ];

        const x = 10;
        let y = 25;
        const lineHeight = 25;

        this.ctx.font = '14px Arial';
        this.ctx.fillStyle = '#ffffff';
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 3;

        for (const line of lines) {
            this.ctx.strokeText(line, x, y);
            this.ctx.fillText(line, x, y);
            y += lineHeight;
        }
    }

    /**
     * Captures canvas as image
     * @param {string} format - Image format ('image/png', 'image/jpeg')
     * @returns {string} Data URL
     */
    captureImage(format = 'image/png') {
        return this.canvas.toDataURL(format);
    }

    /**
     * Updates rendering configuration
     * @param {Object} config - New configuration
     */
    updateConfig(config) {
        this.config = { ...this.config, ...config };
    }

    /**
     * Gets current configuration
     * @returns {Object} Current configuration
     */
    getConfig() {
        return { ...this.config };
    }
}
