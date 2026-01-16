/**
 * Dashboard
 * Manages the UI dashboard with live statistics, object counts,
 * detection history, and data export functionality
 */

class Dashboard {
    constructor() {
        // DOM elements
        this.elements = {
            totalCount: document.getElementById('totalCount'),
            activeCount: document.getElementById('activeCount'),
            objectTableBody: document.getElementById('objectTableBody'),
            historyList: document.getElementById('historyList'),
            fpsCounter: document.getElementById('fpsCounter'),
            statusDot: document.getElementById('statusDot'),
            statusText: document.getElementById('statusText'),
            resolutionBadge: document.getElementById('resolutionBadge'),
            inferenceBadge: document.getElementById('inferenceBadge')
        };

        // Data tracking
        this.detectionHistory = [];
        this.fpsHistory = [];
        this.lastUpdateTime = Date.now();
        this.updateCount = 0;

        // Configuration
        this.config = {
            maxHistoryDisplay: 50,      // Max history entries to show in UI
            maxHistoryStore: 1000,      // Max history entries to store
            fpsWindowSize: 30,          // FPS calculation window
            updateThrottle: 100         // Min ms between UI updates
        };

        // Last update timestamp for throttling
        this.lastDOMUpdate = 0;
    }

    /**
     * Updates dashboard with new data
     * @param {Object} data - Update data
     */
    update(data) {
        const now = Date.now();

        // Throttle DOM updates for performance
        if (now - this.lastDOMUpdate < this.config.updateThrottle) {
            return;
        }
        this.lastDOMUpdate = now;

        const { trackedObjects, countUpdate, inferenceTime } = data;

        // Update counts
        this.updateCounts(countUpdate);

        // Update object table
        this.updateObjectTable(trackedObjects, countUpdate.classCounts);

        // Update history for new detections
        if (countUpdate.newDetections && countUpdate.newDetections.length > 0) {
            this.addHistoryEntries(countUpdate.newDetections);
        }

        // Update FPS and inference time
        if (inferenceTime !== undefined) {
            this.updatePerformanceMetrics(inferenceTime);
        }

        this.updateCount++;
    }

    /**
     * Updates count displays
     * @param {Object} countUpdate - Count update data
     */
    updateCounts(countUpdate) {
        if (this.elements.totalCount) {
            this.elements.totalCount.textContent = countUpdate.totalCount || 0;
        }

        if (this.elements.activeCount) {
            this.elements.activeCount.textContent = countUpdate.activeCount || 0;
        }
    }

    /**
     * Updates object table with class counts and confidence
     * @param {Array} trackedObjects - Currently tracked objects
     * @param {Object} classCounts - Total counts per class
     */
    updateObjectTable(trackedObjects, classCounts) {
        if (!this.elements.objectTableBody) return;

        // Calculate statistics per class
        const classStats = new Map();

        for (const obj of trackedObjects) {
            if (!classStats.has(obj.className)) {
                classStats.set(obj.className, {
                    scores: [],
                    activeCount: 0
                });
            }

            const stats = classStats.get(obj.className);
            stats.scores.push(obj.score);
            stats.activeCount++;
        }

        // Build table rows
        const rows = [];

        // If we have data, show it
        if (classStats.size > 0) {
            for (const [className, stats] of classStats) {
                const avgConfidence = stats.scores.reduce((a, b) => a + b, 0) / stats.scores.length;
                const totalCount = classCounts[className] || 0;

                rows.push(`
                    <tr>
                        <td><strong>${className}</strong></td>
                        <td>${totalCount}</td>
                        <td>${(avgConfidence * 100).toFixed(1)}%</td>
                    </tr>
                `);
            }

            // Sort rows by class name
            rows.sort();

            this.elements.objectTableBody.innerHTML = rows.join('');
        } else if (Object.keys(classCounts).length === 0) {
            // No detections yet
            this.elements.objectTableBody.innerHTML = `
                <tr>
                    <td colspan="3" class="empty-state">No detections yet</td>
                </tr>
            `;
        } else {
            // Have historical data but nothing active
            const historicalRows = [];
            for (const [className, count] of Object.entries(classCounts)) {
                historicalRows.push(`
                    <tr>
                        <td><strong>${className}</strong></td>
                        <td>${count}</td>
                        <td class="text-muted">—</td>
                    </tr>
                `);
            }
            this.elements.objectTableBody.innerHTML = historicalRows.join('');
        }
    }

    /**
     * Adds new detection entries to history list
     * @param {Array} newDetections - Array of newly detected objects
     */
    addHistoryEntries(newDetections) {
        if (!this.elements.historyList) return;

        for (const obj of newDetections) {
            const entry = {
                timestamp: new Date(),
                className: obj.className,
                id: obj.id,
                confidence: obj.score
            };

            this.detectionHistory.push(entry);

            // Create HTML for history entry
            const entryHTML = this.createHistoryEntryHTML(entry);

            // Add to UI (prepend for newest first)
            this.elements.historyList.insertAdjacentHTML('afterbegin', entryHTML);
        }

        // Remove empty state if it exists
        const emptyState = this.elements.historyList.querySelector('.empty-state');
        if (emptyState) {
            emptyState.remove();
        }

        // Keep only last N entries in UI
        while (this.elements.historyList.children.length > this.config.maxHistoryDisplay) {
            this.elements.historyList.removeChild(this.elements.historyList.lastChild);
        }

        // Keep only last N entries in storage
        if (this.detectionHistory.length > this.config.maxHistoryStore) {
            this.detectionHistory = this.detectionHistory.slice(-this.config.maxHistoryStore);
        }
    }

    /**
     * Creates HTML for a history entry
     * @param {Object} entry - History entry
     * @returns {string} HTML string
     */
    createHistoryEntryHTML(entry) {
        return `
            <div class="history-entry">
                <span class="time">${formatTime(entry.timestamp)}</span>
                <span class="object">${entry.className}</span>
                <span class="id">ID:${String(entry.id).padStart(2, '0')}</span>
                <span class="confidence">${(entry.confidence * 100).toFixed(1)}%</span>
            </div>
        `;
    }

    /**
     * Updates FPS counter and inference time
     * @param {number} inferenceTime - Inference time in ms
     */
    updatePerformanceMetrics(inferenceTime) {
        // Calculate FPS
        const now = Date.now();
        const elapsed = now - this.lastUpdateTime;
        const fps = 1000 / elapsed;

        this.fpsHistory.push(fps);
        if (this.fpsHistory.length > this.config.fpsWindowSize) {
            this.fpsHistory.shift();
        }

        const avgFps = this.fpsHistory.reduce((a, b) => a + b, 0) / this.fpsHistory.length;

        // Update FPS counter
        if (this.elements.fpsCounter) {
            this.elements.fpsCounter.textContent = `${avgFps.toFixed(1)} FPS`;
        }

        // Update inference time badge
        if (this.elements.inferenceBadge) {
            this.elements.inferenceBadge.textContent = `${inferenceTime.toFixed(0)} ms`;
        }

        this.lastUpdateTime = now;
    }

    /**
     * Updates status indicator
     * @param {string} status - Status: 'ready', 'active', 'error'
     * @param {string} text - Status text
     */
    updateStatus(status, text) {
        if (this.elements.statusDot) {
            this.elements.statusDot.className = 'status-dot';
            if (status === 'active') {
                this.elements.statusDot.classList.add('active');
            } else if (status === 'error') {
                this.elements.statusDot.classList.add('error');
            }
        }

        if (this.elements.statusText) {
            this.elements.statusText.textContent = text;
        }
    }

    /**
     * Updates video resolution badge
     * @param {number} width - Video width
     * @param {number} height - Video height
     */
    updateResolution(width, height) {
        if (this.elements.resolutionBadge) {
            this.elements.resolutionBadge.textContent = `${width}×${height}`;
        }
    }

    /**
     * Generates CSV from detection history
     * @returns {string} CSV formatted data
     */
    generateCSV() {
        const headers = ['Timestamp', 'Class', 'ID', 'Confidence'];

        const rows = this.detectionHistory.map(entry => [
            entry.timestamp.toISOString(),
            entry.className,
            entry.id,
            entry.confidence.toFixed(4)
        ]);

        const csv = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');

        return csv;
    }

    /**
     * Generates detailed CSV with summary statistics
     * @param {Object} counter - ObjectCounter instance
     * @returns {string} Detailed CSV
     */
    generateDetailedCSV(counter) {
        if (!counter) {
            return this.generateCSV();
        }

        return counter.generateCSV();
    }

    /**
     * Exports detection data as CSV file
     * @param {Object} counter - ObjectCounter instance (optional)
     */
    exportCSV(counter = null) {
        const csv = counter ? this.generateDetailedCSV(counter) : this.generateCSV();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `detections-${timestamp}.csv`;

        downloadFile(csv, filename, 'text/csv');

        showSuccess(`Exported ${this.detectionHistory.length} detections to ${filename}`);
    }

    /**
     * Exports summary statistics as CSV
     * @param {Object} counter - ObjectCounter instance
     */
    exportSummaryCSV(counter) {
        if (!counter) {
            showError('Counter not available for export');
            return;
        }

        const csv = counter.generateSummaryCSV();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `summary-${timestamp}.csv`;

        downloadFile(csv, filename, 'text/csv');

        showSuccess(`Exported summary to ${filename}`);
    }

    /**
     * Clears history display
     */
    clearHistory() {
        if (this.elements.historyList) {
            this.elements.historyList.innerHTML = `
                <div class="empty-state">Waiting for detections...</div>
            `;
        }
        this.detectionHistory = [];
    }

    /**
     * Resets dashboard to initial state
     */
    reset() {
        this.clearHistory();

        if (this.elements.totalCount) {
            this.elements.totalCount.textContent = '0';
        }

        if (this.elements.activeCount) {
            this.elements.activeCount.textContent = '0';
        }

        if (this.elements.objectTableBody) {
            this.elements.objectTableBody.innerHTML = `
                <tr>
                    <td colspan="3" class="empty-state">No detections yet</td>
                </tr>
            `;
        }

        this.fpsHistory = [];
        this.updateCount = 0;

        this.updateStatus('ready', 'Ready');
    }

    /**
     * Gets dashboard statistics
     * @returns {Object} Statistics
     */
    getStats() {
        return {
            totalUpdates: this.updateCount,
            historyEntries: this.detectionHistory.length,
            averageFPS: this.fpsHistory.length > 0
                ? this.fpsHistory.reduce((a, b) => a + b, 0) / this.fpsHistory.length
                : 0
        };
    }

    /**
     * Shows loading state
     * @param {string} message - Loading message
     */
    showLoading(message = 'Loading...') {
        this.updateStatus('loading', message);
    }

    /**
     * Shows error state
     * @param {string} message - Error message
     */
    showError(message) {
        this.updateStatus('error', message);
        showError(message);
    }

    /**
     * Shows success state
     * @param {string} message - Success message
     */
    showSuccess(message) {
        this.updateStatus('active', 'Detecting');
        showSuccess(message);
    }

    /**
     * Updates configuration
     * @param {Object} config - New configuration
     */
    updateConfig(config) {
        this.config = { ...this.config, ...config };
    }
}
