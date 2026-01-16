/**
 * Object Counter
 * Counts objects uniquely - each object is counted only once when first detected
 * Maintains per-class counts and detection history
 */

class ObjectCounter {
    constructor() {
        this.countedIds = new Set();        // IDs that have been counted
        this.classCounts = new Map();       // class name -> count
        this.history = [];                  // Detection history log
        this.activeObjects = new Map();     // id -> object info (currently visible)
        this.allDetectedObjects = new Map(); // id -> full object data (all time)
    }

    /**
     * Updates counter with current tracked objects
     * @param {Array} trackedObjects - Array of TrackedObject instances
     * @returns {Object} Update information
     */
    update(trackedObjects) {
        const currentIds = new Set();
        const newDetections = [];

        for (const obj of trackedObjects) {
            currentIds.add(obj.id);

            // Check if this is a new object (first time seeing it)
            if (!this.countedIds.has(obj.id)) {
                // Count it
                this.countObject(obj);
                newDetections.push(obj);
            }

            // Update active tracking
            this.activeObjects.set(obj.id, {
                id: obj.id,
                className: obj.className,
                confidence: obj.score,
                lastSeen: new Date(),
                bbox: obj.bbox
            });

            // Update all-time tracking
            this.allDetectedObjects.set(obj.id, obj);
        }

        // Remove objects that are no longer active
        for (const [id, objInfo] of this.activeObjects) {
            if (!currentIds.has(id)) {
                this.activeObjects.delete(id);
            }
        }

        return {
            newDetections,
            classCounts: this.getClassCounts(),
            totalCount: this.getTotalCount(),
            activeCount: this.getActiveCount()
        };
    }

    /**
     * Counts a new object
     * @param {TrackedObject} obj - Object to count
     */
    countObject(obj) {
        // Mark as counted
        this.countedIds.add(obj.id);

        // Increment class count
        const currentCount = this.classCounts.get(obj.className) || 0;
        this.classCounts.set(obj.className, currentCount + 1);

        // Add to history
        const historyEntry = {
            timestamp: new Date(),
            className: obj.className,
            id: obj.id,
            confidence: obj.score,
            bbox: { ...obj.bbox }
        };

        this.history.push(historyEntry);

        console.log(`New object counted: ${obj.className} (ID: ${obj.id})`);
    }

    /**
     * Gets count for a specific class
     * @param {string} className - Class name
     * @returns {number} Count for that class
     */
    getClassCount(className) {
        return this.classCounts.get(className) || 0;
    }

    /**
     * Gets counts for all classes
     * @returns {Object} Object with class names as keys and counts as values
     */
    getClassCounts() {
        return Object.fromEntries(this.classCounts);
    }

    /**
     * Gets total count across all classes
     * @returns {number} Total count
     */
    getTotalCount() {
        return this.countedIds.size;
    }

    /**
     * Gets count of currently active (visible) objects
     * @returns {number} Active object count
     */
    getActiveCount() {
        return this.activeObjects.size;
    }

    /**
     * Gets recent history entries
     * @param {number} limit - Maximum number of entries to return
     * @returns {Array} History entries
     */
    getHistory(limit = 100) {
        return this.history.slice(-limit);
    }

    /**
     * Gets all history entries
     * @returns {Array} All history entries
     */
    getAllHistory() {
        return [...this.history];
    }

    /**
     * Gets active objects list
     * @returns {Array} Currently active objects
     */
    getActiveObjects() {
        return Array.from(this.activeObjects.values());
    }

    /**
     * Gets statistics by class
     * @returns {Object} Statistics per class
     */
    getStatsByClass() {
        const stats = {};

        for (const [className, count] of this.classCounts) {
            // Get all objects of this class
            const classObjects = Array.from(this.allDetectedObjects.values())
                .filter(obj => obj.className === className);

            // Calculate statistics
            const confidences = classObjects.map(obj => obj.score);
            const avgConfidence = confidences.length > 0
                ? confidences.reduce((a, b) => a + b, 0) / confidences.length
                : 0;

            stats[className] = {
                count: count,
                averageConfidence: avgConfidence,
                maxConfidence: Math.max(...confidences, 0),
                minConfidence: Math.min(...confidences, 1),
                currentlyActive: Array.from(this.activeObjects.values())
                    .filter(obj => obj.className === className).length
            };
        }

        return stats;
    }

    /**
     * Gets summary statistics
     * @returns {Object} Summary statistics
     */
    getSummary() {
        const allConfidences = Array.from(this.allDetectedObjects.values())
            .map(obj => obj.score);

        return {
            totalCounted: this.getTotalCount(),
            currentlyActive: this.getActiveCount(),
            uniqueClasses: this.classCounts.size,
            averageConfidence: allConfidences.length > 0
                ? allConfidences.reduce((a, b) => a + b, 0) / allConfidences.length
                : 0,
            classCounts: this.getClassCounts(),
            detectionRate: this.history.length > 0
                ? this.history.length / ((Date.now() - this.history[0].timestamp.getTime()) / 1000)
                : 0
        };
    }

    /**
     * Resets all counters and history
     */
    reset() {
        this.countedIds.clear();
        this.classCounts.clear();
        this.history = [];
        this.activeObjects.clear();
        this.allDetectedObjects.clear();

        console.log('Counter reset');
    }

    /**
     * Exports data for CSV/JSON export
     * @returns {Object} Export data
     */
    exportData() {
        return {
            summary: this.getSummary(),
            classCounts: this.getClassCounts(),
            statsByClass: this.getStatsByClass(),
            history: this.history.map(entry => ({
                timestamp: entry.timestamp.toISOString(),
                className: entry.className,
                id: entry.id,
                confidence: entry.confidence.toFixed(4),
                bbox: entry.bbox
            })),
            exportedAt: new Date().toISOString()
        };
    }

    /**
     * Generates CSV string for export
     * @returns {string} CSV formatted data
     */
    generateCSV() {
        const headers = ['Timestamp', 'Class', 'ID', 'Confidence', 'X', 'Y', 'Width', 'Height'];

        const rows = this.history.map(entry => [
            entry.timestamp.toISOString(),
            entry.className,
            entry.id,
            entry.confidence.toFixed(4),
            Math.round(entry.bbox.x),
            Math.round(entry.bbox.y),
            Math.round(entry.bbox.width),
            Math.round(entry.bbox.height)
        ]);

        const csv = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');

        return csv;
    }

    /**
     * Generates summary CSV
     * @returns {string} Summary CSV
     */
    generateSummaryCSV() {
        const stats = this.getStatsByClass();

        const headers = ['Class', 'Total Count', 'Currently Active', 'Avg Confidence', 'Max Confidence', 'Min Confidence'];

        const rows = Object.entries(stats).map(([className, data]) => [
            className,
            data.count,
            data.currentlyActive,
            data.averageConfidence.toFixed(4),
            data.maxConfidence.toFixed(4),
            data.minConfidence.toFixed(4)
        ]);

        const csv = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');

        return csv;
    }

    /**
     * Checks if an object with given ID has been counted
     * @param {number} id - Object ID
     * @returns {boolean} True if counted
     */
    isCounted(id) {
        return this.countedIds.has(id);
    }

    /**
     * Gets time since last detection
     * @returns {number} Milliseconds since last detection (or null if no detections)
     */
    getTimeSinceLastDetection() {
        if (this.history.length === 0) return null;

        const lastDetection = this.history[this.history.length - 1];
        return Date.now() - lastDetection.timestamp.getTime();
    }

    /**
     * Gets detection rate (detections per second)
     * @param {number} windowSeconds - Time window in seconds (default: 60)
     * @returns {number} Detections per second
     */
    getDetectionRate(windowSeconds = 60) {
        const cutoffTime = Date.now() - (windowSeconds * 1000);
        const recentDetections = this.history.filter(
            entry => entry.timestamp.getTime() > cutoffTime
        );

        if (recentDetections.length === 0) return 0;

        const timeSpan = (Date.now() - recentDetections[0].timestamp.getTime()) / 1000;
        return timeSpan > 0 ? recentDetections.length / timeSpan : 0;
    }

    /**
     * Gets class distribution (percentage breakdown)
     * @returns {Object} Class distribution percentages
     */
    getClassDistribution() {
        const total = this.getTotalCount();
        if (total === 0) return {};

        const distribution = {};
        for (const [className, count] of this.classCounts) {
            distribution[className] = {
                count: count,
                percentage: (count / total) * 100
            };
        }

        return distribution;
    }

    /**
     * Gets most detected class
     * @returns {Object|null} {className, count} or null
     */
    getMostDetectedClass() {
        if (this.classCounts.size === 0) return null;

        let maxClass = null;
        let maxCount = 0;

        for (const [className, count] of this.classCounts) {
            if (count > maxCount) {
                maxCount = count;
                maxClass = className;
            }
        }

        return { className: maxClass, count: maxCount };
    }
}
