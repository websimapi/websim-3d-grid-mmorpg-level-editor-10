// Global variables
window.gridBlocks = {};

// Debug info update function
window.updateDebugInfo = function(debugInfo) {
    const content = document.getElementById('debug-content');
    content.innerHTML = `Mouse Position (screen): ${debugInfo.mousePosition.x}, ${debugInfo.mousePosition.y}
Normalized Mouse: ${debugInfo.normalizedMouse.x.toFixed(3)}, ${debugInfo.normalizedMouse.y.toFixed(3)}
Camera Position: ${JSON.stringify(debugInfo.cameraPosition)}
Raycast Hit: ${debugInfo.raycastHit ? 'Yes' : 'No'}
${debugInfo.raycastHit ? `Hit Position: ${JSON.stringify(debugInfo.raycastHit)}` : ''}
Grid Position: ${JSON.stringify(debugInfo.gridPosition)}
Last Action: ${debugInfo.lastAction || 'None'}
Active Blocks: ${Object.keys(window.gridBlocks).length}
Active Assets: ${window.assets?.placedAssets.length || 0}
Block Positions: ${JSON.stringify(Object.keys(window.gridBlocks), null, 2)}`;
};

// Initialize the application
function init() {
    // Initialize renderer
    window.rendererManager.init();
    
    // Set default tool
    window.rendererManager.setTool('place-block');
    
    // Start animation loop
    window.rendererManager.animate();
    
    // Load saved settings
    loadSettings();
}

function loadSettings() {
    // Load block type preference
    const savedBlockType = localStorage.getItem('levelEditor_blockType');
    if (savedBlockType) {
        document.getElementById('block-type').value = savedBlockType;
    }
    
    // Load block orientation preference  
    const savedOrientation = localStorage.getItem('levelEditor_blockOrientation');
    if (savedOrientation) {
        document.getElementById('block-orientation').value = savedOrientation;
    }
    
    // Load block color preference
    const savedColor = localStorage.getItem('levelEditor_blockColor');
    if (savedColor) {
        document.getElementById('block-color').value = savedColor;
    }
}

function saveSettings() {
    localStorage.setItem('levelEditor_blockType', document.getElementById('block-type').value);
    localStorage.setItem('levelEditor_blockOrientation', document.getElementById('block-orientation').value);
    localStorage.setItem('levelEditor_blockColor', document.getElementById('block-color').value);
}

// Save settings when they change
document.getElementById('block-type').addEventListener('change', saveSettings);
document.getElementById('block-orientation').addEventListener('change', saveSettings);
document.getElementById('block-color').addEventListener('change', saveSettings);

// Initialize when page loads
document.addEventListener('DOMContentLoaded', init);

