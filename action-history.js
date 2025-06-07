class ActionHistory {
    constructor() {
        this.history = [];
        this.redoHistory = [];
        this.maxHistorySize = 100;
        this.historyUI = document.getElementById('action-history');
        this.init();
    }

    init() {
        this.updateRedoButton();
    }

    addAction(description, data = {}) {
        // Clear redo history when new action is added
        this.redoHistory = [];
        this.updateRedoButton();

        const action = {
            description: description,
            data: data,
            timestamp: Date.now()
        };

        this.history.push(action);

        // Limit history size
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
        }

        // Update UI
        this.addActionToUI(description);
        
        // Auto-backup
        if (window.fileManager) {
            window.fileManager.saveAutoBackup();
        }
    }

    addActionToUI(description) {
        const actionItem = document.createElement('div');
        actionItem.textContent = description;
        this.historyUI.appendChild(actionItem);

        // Scroll to bottom
        const historySection = this.historyUI.closest('.section-content');
        if (historySection && historySection.classList.contains('expanded')) {
            actionItem.scrollIntoView({ behavior: 'smooth' });
        }
    }

    undo() {
        if (this.history.length === 0) return;

        const lastAction = this.history.pop();
        this.redoHistory.push(lastAction);
        this.updateRedoButton();

        // Remove from UI
        const actionItem = this.historyUI.lastChild;
        if (actionItem) {
            this.historyUI.removeChild(actionItem);
        }

        // Execute undo
        this.executeUndo(lastAction);
    }

    redo() {
        if (this.redoHistory.length === 0) return;

        const actionToRedo = this.redoHistory.pop();
        this.updateRedoButton();

        // Execute redo
        this.executeRedo(actionToRedo);

        // Add back to history
        this.history.push(actionToRedo);
        this.addActionToUI(actionToRedo.description);
    }

    executeUndo(action) {
        switch (action.data.type) {
            case 'placeBlock':
                if (window.blockTools) {
                    window.blockTools.removeBlock(action.data.key);
                }
                break;

            case 'removeBlock':
                if (window.blockTools && action.data.position) {
                    const position = new THREE.Vector3(action.data.position.x, action.data.position.y, action.data.position.z);
                    const block = window.blockTools.addBlock(position, action.data.blockData?.type || 'half');
                    
                    if (action.data.blockData) {
                        if (action.data.blockData.orientation) {
                            block.userData.orientation = action.data.blockData.orientation;
                            block.rotation.y = window.blockTools.getRotationFromOrientation(action.data.blockData.orientation);
                        }
                        if (action.data.blockData.color) {
                            block.material.color.set('#' + action.data.blockData.color);
                        }
                    }
                    
                    window.gridBlocks[action.data.key] = block;
                    window.blockTools.updateBlocksList();
                }
                break;

            case 'changeBlockColor':
                if (window.gridBlocks[action.data.blockKey]) {
                    const block = window.gridBlocks[action.data.blockKey];
                    block.material.color.set('#' + action.data.previousColor);
                    if (window.blockTools.selectedBlock === block) {
                        document.getElementById('block-color').value = '#' + action.data.previousColor;
                    }
                }
                break;

            case 'changeBlockOrientation':
                if (window.gridBlocks[action.data.blockKey]) {
                    const block = window.gridBlocks[action.data.blockKey];
                    block.userData.orientation = action.data.previousOrientation;
                    block.rotation.y = window.blockTools.getRotationFromOrientation(action.data.previousOrientation);
                    if (window.blockTools.selectedBlock === block) {
                        document.getElementById('block-orientation').value = action.data.previousOrientation;
                    }
                }
                break;

            case 'placeAsset':
                if (window.assets && action.data.assetData) {
                    window.assets.deletePlacedAsset(action.data.assetData.id);
                }
                break;

            case 'deleteAsset':
                if (window.assets && action.data.assetData) {
                    this.restoreDeletedAsset(action.data.assetData);
                }
                break;

            case 'fillBlocks':
                if (window.blockTools && action.data.blocks) {
                    action.data.blocks.forEach(blockData => {
                        window.blockTools.removeBlock(blockData.key);
                    });
                }
                break;

            case 'applyTexture':
                if (window.gridBlocks[action.data.blockKey]) {
                    const block = window.gridBlocks[action.data.blockKey];
                    block.material.map = action.data.previousTexture;
                    if (!action.data.previousTexture) {
                        block.material.color.set('#' + action.data.previousColor);
                    }
                    block.material.needsUpdate = true;
                }
                break;

            // Add more undo cases as needed
        }
    }

    executeRedo(action) {
        switch (action.data.type) {
            case 'placeBlock':
                if (window.blockTools) {
                    const position = new THREE.Vector3(action.data.position.x, action.data.position.y, action.data.position.z);
                    const block = window.blockTools.addBlock(position, action.data.blockType);
                    window.gridBlocks[action.data.key] = block;
                    window.blockTools.updateBlocksList();
                }
                break;

            case 'removeBlock':
                if (window.blockTools) {
                    window.blockTools.removeBlock(action.data.key);
                }
                break;

            case 'changeBlockColor':
                if (window.gridBlocks[action.data.blockKey]) {
                    const block = window.gridBlocks[action.data.blockKey];
                    block.material.color.set('#' + action.data.newColor);
                    if (window.blockTools.selectedBlock === block) {
                        document.getElementById('block-color').value = '#' + action.data.newColor;
                    }
                }
                break;

            // Add more redo cases as needed
        }
    }

    restoreDeletedAsset(assetData) {
        if (window.assets && window.assets.loader) {
            window.assets.loader.load(assetData.url, (gltf) => {
                const model = gltf.scene;
                model.position.set(assetData.position.x, assetData.position.y, assetData.position.z);
                model.rotation.set(assetData.rotation.x, assetData.rotation.y, assetData.rotation.z);
                model.scale.set(assetData.scale.x, assetData.scale.y, assetData.scale.z);
                model.userData.url = assetData.url;
                model.userData.name = assetData.name;
                
                if (window.rendererManager) {
                    window.rendererManager.scene.add(model);
                }

                const asset = {
                    id: assetData.id,
                    model: model,
                    position: model.position.clone(),
                    url: assetData.url,
                    name: assetData.name,
                    type: assetData.type || 'scene object'
                };

                window.assets.placedAssets.push(asset);
                window.assets.addPlacedAssetToList(asset);
            });
        }
    }

    updateRedoButton() {
        const redoButton = document.getElementById('redo-action');
        redoButton.disabled = this.redoHistory.length === 0;
    }

    getHistory() {
        return this.history;
    }

    importHistory(historyData) {
        this.history = historyData || [];
        this.redoHistory = [];
        this.updateRedoButton();

        // Update UI
        this.historyUI.innerHTML = '';
        this.history.forEach(action => {
            this.addActionToUI(action.description);
        });
    }

    clearHistory() {
        this.history = [];
        this.redoHistory = [];
        this.historyUI.innerHTML = '';
        this.updateRedoButton();
    }
}

// Initialize action history
window.actionHistory = new ActionHistory();

