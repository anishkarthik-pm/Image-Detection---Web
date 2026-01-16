/**
 * Object Tracker
 * Tracks objects across frames using IOU (Intersection over Union) matching
 * Assigns unique IDs and maintains object lifecycle
 */

class ObjectTracker {
    constructor(options = {}) {
        this.nextId = 1;
        this.trackedObjects = new Map(); // id -> TrackedObject
        this.frameCount = 0;

        // Configuration
        this.config = {
            maxAge: options.maxAge || 30,           // Max frames to keep lost objects
            iouThreshold: options.iouThreshold || 0.3,  // Min IOU for matching
            minConfidence: options.minConfidence || 0.3, // Min confidence to track
            maxDistance: options.maxDistance || 100  // Max centroid distance for matching
        };
    }

    /**
     * Updates tracker with new detections from current frame
     * @param {Array} detections - Array of detection objects
     * @returns {Array} Array of tracked objects
     */
    update(detections) {
        this.frameCount++;

        // Filter detections by minimum confidence
        const validDetections = detections.filter(det => det.score >= this.config.minConfidence);

        // Match detections to existing tracked objects
        const matches = this.matchDetections(validDetections);

        // Update matched objects
        matches.matched.forEach(({ detection, trackId }) => {
            const tracked = this.trackedObjects.get(trackId);
            tracked.update(detection, this.frameCount);
        });

        // Create new tracks for unmatched detections
        matches.unmatchedDetections.forEach(detection => {
            const newTrack = new TrackedObject(
                this.nextId++,
                detection,
                this.frameCount
            );
            this.trackedObjects.set(newTrack.id, newTrack);
        });

        // Mark unmatched tracks as lost and increment age
        matches.unmatchedTracks.forEach(trackId => {
            const tracked = this.trackedObjects.get(trackId);
            if (tracked) {
                tracked.markLost();
            }
        });

        // Remove old lost tracks
        this.cleanupOldTracks();

        // Return active tracked objects
        return Array.from(this.trackedObjects.values())
            .filter(obj => obj.isActive());
    }

    /**
     * Matches detections to existing tracks using IOU and class matching
     * @param {Array} detections - Current frame detections
     * @returns {Object} Matching results
     */
    matchDetections(detections) {
        const matched = [];
        const unmatchedDetections = [];
        const unmatchedTracks = new Set(this.trackedObjects.keys());

        // Sort detections by confidence (highest first)
        const sortedDetections = [...detections].sort((a, b) => b.score - a.score);

        for (const detection of sortedDetections) {
            let bestMatch = null;
            let bestScore = this.config.iouThreshold;
            let matchType = null;

            // Find best matching tracked object
            for (const [trackId, tracked] of this.trackedObjects) {
                // Skip if already matched
                if (!unmatchedTracks.has(trackId)) continue;

                // Only match same class
                if (tracked.className !== detection.className) continue;

                // Calculate IOU
                const iou = this.calculateIOU(detection.bbox, tracked.bbox);

                // Calculate centroid distance (normalized by frame diagonal)
                const distance = this.calculateCentroidDistance(
                    detection.bbox,
                    tracked.bbox
                );

                // Combined matching score (IOU weighted more heavily)
                const score = iou * 0.8 + (1 - distance / this.config.maxDistance) * 0.2;

                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = trackId;
                    matchType = 'iou';
                }
            }

            if (bestMatch !== null) {
                matched.push({ detection, trackId: bestMatch });
                unmatchedTracks.delete(bestMatch);
            } else {
                unmatchedDetections.push(detection);
            }
        }

        return {
            matched,
            unmatchedDetections,
            unmatchedTracks: Array.from(unmatchedTracks)
        };
    }

    /**
     * Calculates Intersection over Union between two bounding boxes
     * @param {Object} box1 - First bounding box {x, y, width, height}
     * @param {Object} box2 - Second bounding box
     * @returns {number} IOU value (0-1)
     */
    calculateIOU(box1, box2) {
        // Calculate intersection coordinates
        const x1 = Math.max(box1.x, box2.x);
        const y1 = Math.max(box1.y, box2.y);
        const x2 = Math.min(box1.x + box1.width, box2.x + box2.width);
        const y2 = Math.min(box1.y + box1.height, box2.y + box2.height);

        // Calculate intersection area
        const intersectionWidth = Math.max(0, x2 - x1);
        const intersectionHeight = Math.max(0, y2 - y1);
        const intersection = intersectionWidth * intersectionHeight;

        // Calculate union area
        const area1 = box1.width * box1.height;
        const area2 = box2.width * box2.height;
        const union = area1 + area2 - intersection;

        // Avoid division by zero
        if (union === 0) return 0;

        return intersection / union;
    }

    /**
     * Calculates Euclidean distance between centroids
     * @param {Object} box1 - First bounding box
     * @param {Object} box2 - Second bounding box
     * @returns {number} Distance in pixels
     */
    calculateCentroidDistance(box1, box2) {
        const c1x = box1.x + box1.width / 2;
        const c1y = box1.y + box1.height / 2;
        const c2x = box2.x + box2.width / 2;
        const c2y = box2.y + box2.height / 2;

        return Math.sqrt(Math.pow(c2x - c1x, 2) + Math.pow(c2y - c1y, 2));
    }

    /**
     * Removes tracks that have been lost for too long
     */
    cleanupOldTracks() {
        for (const [id, tracked] of this.trackedObjects) {
            if (tracked.age > this.config.maxAge) {
                this.trackedObjects.delete(id);
            }
        }
    }

    /**
     * Gets all tracked objects (including lost ones)
     * @returns {Array} All tracked objects
     */
    getAllTracks() {
        return Array.from(this.trackedObjects.values());
    }

    /**
     * Gets count of active tracks
     * @returns {number} Number of active tracks
     */
    getActiveCount() {
        return this.getAllTracks().filter(obj => obj.isActive()).length;
    }

    /**
     * Resets the tracker
     */
    reset() {
        this.trackedObjects.clear();
        this.frameCount = 0;
        this.nextId = 1;
    }

    /**
     * Gets tracker statistics
     * @returns {Object} Statistics
     */
    getStats() {
        const tracks = this.getAllTracks();
        const active = tracks.filter(t => t.isActive());
        const lost = tracks.filter(t => t.isLost);

        return {
            totalTracks: tracks.length,
            activeTracks: active.length,
            lostTracks: lost.length,
            frameCount: this.frameCount,
            nextId: this.nextId
        };
    }
}

/**
 * Tracked Object Class
 * Represents a single tracked object with lifecycle management
 */
class TrackedObject {
    constructor(id, detection, frameCount) {
        this.id = id;
        this.className = detection.className || detection.class;
        this.bbox = { ...detection.bbox };
        this.score = detection.score;

        // Timestamps
        this.firstSeen = frameCount;
        this.lastSeen = frameCount;

        // Lifecycle
        this.age = 0;           // Frames since last seen
        this.isLost = false;    // Whether object is currently visible
        this.lifetime = 0;      // Total frames tracked

        // Confidence tracking
        this.confidenceHistory = [detection.score];
        this.maxConfidence = detection.score;
        this.minConfidence = detection.score;

        // Position tracking for velocity estimation
        this.positionHistory = [this.getCentroid()];
        this.velocity = { x: 0, y: 0 };
    }

    /**
     * Updates tracked object with new detection
     * @param {Object} detection - New detection data
     * @param {number} frameCount - Current frame number
     */
    update(detection, frameCount) {
        // Update bounding box
        this.bbox = { ...detection.bbox };
        this.score = detection.score;
        this.lastSeen = frameCount;
        this.age = 0;
        this.isLost = false;
        this.lifetime++;

        // Update confidence tracking
        this.confidenceHistory.push(detection.score);
        this.maxConfidence = Math.max(this.maxConfidence, detection.score);
        this.minConfidence = Math.min(this.minConfidence, detection.score);

        // Keep only last 10 confidence values
        if (this.confidenceHistory.length > 10) {
            this.confidenceHistory.shift();
        }

        // Update position history and velocity
        const currentCentroid = this.getCentroid();
        if (this.positionHistory.length > 0) {
            const prevCentroid = this.positionHistory[this.positionHistory.length - 1];
            this.velocity = {
                x: currentCentroid.x - prevCentroid.x,
                y: currentCentroid.y - prevCentroid.y
            };
        }

        this.positionHistory.push(currentCentroid);

        // Keep only last 5 positions
        if (this.positionHistory.length > 5) {
            this.positionHistory.shift();
        }
    }

    /**
     * Marks object as lost (not detected in current frame)
     */
    markLost() {
        this.isLost = true;
        this.age++;
    }

    /**
     * Checks if object is currently active (visible)
     * @returns {boolean} True if active
     */
    isActive() {
        return !this.isLost;
    }

    /**
     * Gets average confidence over recent detections
     * @returns {number} Average confidence (0-1)
     */
    getAverageConfidence() {
        if (this.confidenceHistory.length === 0) return 0;
        return this.confidenceHistory.reduce((a, b) => a + b, 0) / this.confidenceHistory.length;
    }

    /**
     * Gets centroid (center point) of bounding box
     * @returns {Object} {x, y}
     */
    getCentroid() {
        return {
            x: this.bbox.x + this.bbox.width / 2,
            y: this.bbox.y + this.bbox.height / 2
        };
    }

    /**
     * Gets bounding box area
     * @returns {number} Area in pixels
     */
    getArea() {
        return this.bbox.width * this.bbox.height;
    }

    /**
     * Gets object speed (magnitude of velocity)
     * @returns {number} Speed in pixels per frame
     */
    getSpeed() {
        return Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.y * this.velocity.y);
    }

    /**
     * Predicts next position based on velocity
     * @returns {Object} Predicted centroid {x, y}
     */
    predictNextPosition() {
        const centroid = this.getCentroid();
        return {
            x: centroid.x + this.velocity.x,
            y: centroid.y + this.velocity.y
        };
    }

    /**
     * Gets formatted data for export/display
     * @returns {Object} Formatted object data
     */
    toJSON() {
        return {
            id: this.id,
            className: this.className,
            bbox: this.bbox,
            score: this.score,
            averageConfidence: this.getAverageConfidence(),
            firstSeen: this.firstSeen,
            lastSeen: this.lastSeen,
            lifetime: this.lifetime,
            isActive: this.isActive(),
            velocity: this.velocity,
            speed: this.getSpeed()
        };
    }

    /**
     * Gets label string for display
     * Format: [Object Name] – [Confidence %] – ID:XX
     * @returns {string} Formatted label
     */
    getLabel() {
        const confidencePercent = (this.score * 100).toFixed(1);
        const idStr = String(this.id).padStart(2, '0');
        return `${this.className} – ${confidencePercent}% – ID:${idStr}`;
    }
}
