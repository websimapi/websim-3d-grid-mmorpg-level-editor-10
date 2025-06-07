class FileManager {
    constructor() {
        this.autoBackupEnabled = true;
        this.init();
    }

    init() {
        // Auto-backup on changes
        this.setupAutoBackup();
    }

    setupAutoBackup() {
        // Backup every 30 seconds if changes detected
        setInterval(() => {
            if (this.autoBackupEnabled) {
                this.saveAutoBackup();
            }
        }, 30000);
    }

    saveAutoBackup() {
        try {
            const levelData = this.generateLevelData();
            localStorage.setItem('levelEditor_autoBackup', JSON.stringify(levelData));
            localStorage.setItem('levelEditor_autoBackup_timestamp', Date.now().toString());
        } catch (error) {
            console.error('Error saving auto backup:', error);
        }
    }

    loadAutoBackup() {
        try {
            const backup = localStorage.getItem('levelEditor_autoBackup');
            if (backup) {
                const levelData = JSON.parse(backup);
                this.importLevelData(levelData);
                return true;
            }
        } catch (error) {
            console.error('Error loading auto backup:', error);
        }
        return false;
    }

    async exportLevel() {
        const format = await this.promptExportFormat();
        if (!format) return;

        const levelData = this.generateLevelData();
        
        if (format === 'url') {
            this.exportAsJSON(levelData);
        } else if (format === 'zip') {
            await this.exportAsZip(levelData);
        }
    }

    async promptExportFormat() {
        return new Promise((resolve) => {
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.style.display = 'block';
            
            modal.innerHTML = `
                <div class="modal-content">
                    <h3>Export Format</h3>
                    <p>Choose export format:</p>
                    <div class="modal-buttons">
                        <button id="export-url">URL Format</button>
                        <button id="export-zip">ZIP Format</button>
                        <button id="export-cancel">Cancel</button>
                    </div>
                </div>
            `;
            
            document.body.appendChild(modal);
            
            document.getElementById('export-url').addEventListener('click', () => {
                document.body.removeChild(modal);
                resolve('url');
            });
            
            document.getElementById('export-zip').addEventListener('click', () => {
                document.body.removeChild(modal);
                resolve('zip');
            });
            
            document.getElementById('export-cancel').addEventListener('click', () => {
                document.body.removeChild(modal);
                resolve(null);
            });
        });
    }

    generateLevelData() {
        const levelData = {
            blocks: Object.keys(window.gridBlocks || {}).map(key => {
                const [x, y, z] = key.split(',').map(Number);
                const block = window.gridBlocks[key];
                const blockData = {
                    x, y, z,
                    color: block.material.color.getHexString(),
                    type: block.userData.blockType || 'half',
                    orientation: block.userData.orientation || 'north'
                };
                
                if (block.material.map) {
                    blockData.textureUrl = block.material.map.userData?.url;
                }
                
                return blockData;
            }),
            
            assets: (window.assets?.placedAssets || []).map(asset => ({
                id: asset.id,
                url: asset.url,
                name: asset.name,
                type: asset.type || 'scene object',
                position: {
                    x: asset.model.position.x,
                    y: asset.model.position.y,
                    z: asset.model.position.z
                },
                rotation: {
                    x: asset.model.rotation.x,
                    y: asset.model.rotation.y,
                    z: asset.model.rotation.z
                },
                scale: {
                    x: asset.model.scale.x,
                    y: asset.model.scale.y,
                    z: asset.model.scale.z
                }
            })),
            
            assetLibrary: (window.assets?.loadedModels || []).map(model => ({
                url: model.url,
                name: model.name,
                defaultRotation: {
                    x: model.model.rotation.x,
                    y: model.model.rotation.y,
                    z: model.model.rotation.z
                }
            })),
            
            textures: (window.assets?.loadedTextures || []).map(texture => ({
                url: texture.url,
                name: texture.name
            })),
            
            actionHistory: window.actionHistory?.getHistory() || []
        };

        return levelData;
    }

    exportAsJSON(levelData) {
        const blob = new Blob([JSON.stringify(levelData, null, 2)], {
            type: 'application/json'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `level_${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);

        if (window.actionHistory) {
            window.actionHistory.addAction(`Exported level as JSON`, {
                type: 'exportLevel',
                format: 'json',
                blocksCount: levelData.blocks.length,
                assetsCount: levelData.assets.length
            });
        }
    }

    async exportAsZip(levelData) {
        // For now, just export as JSON
        // TODO: Implement actual ZIP export with embedded assets
        this.exportAsJSON(levelData);
    }

    importLevel(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const levelData = JSON.parse(e.target.result);
                
                // Prompt user about clearing current level
                if (confirm('Importing will clear the current level. Continue?')) {
                    this.importLevelData(levelData);
                }
            } catch (error) {
                console.error('Error importing level:', error);
                alert('Error importing level file. Please check the file format.');
            }
        };
        reader.readAsText(file);
    }

    importLevelData(levelData) {
        // Clear current level
        this.clearCurrentLevel();

        // Import asset library first
        if (levelData.assetLibrary) {
            levelData.assetLibrary.forEach(asset => {
                if (window.assets) {
                    window.assets.loadModelFromURL(asset.url, asset.name, asset.defaultRotation);
                }
            });
        }

        // Import textures
        if (levelData.textures) {
            levelData.textures.forEach(texture => {
                if (window.assets) {
                    window.assets.addTextureToLibrary(texture.url, texture.name);
                }
            });
        }

        // Import blocks
        if (levelData.blocks) {
            levelData.blocks.forEach(blockData => {
                if (window.blockTools) {
                    const position = new THREE.Vector3(blockData.x, blockData.y, blockData.z);
                    const block = window.blockTools.addBlock(position, blockData.type || 'half');
                    
                    if (blockData.orientation) {
                        const rotation = this.getRotationFromOrientation(blockData.orientation);
                        block.rotation.y = rotation;
                        block.userData.orientation = blockData.orientation;
                    }
                    
                    if (blockData.color) {
                        block.material.color.set('#' + blockData.color);
                    }
                    
                    if (blockData.textureUrl) {
                        const textureLoader = new THREE.TextureLoader();
                        textureLoader.load(blockData.textureUrl, (texture) => {
                            texture.userData = { url: blockData.textureUrl };
                            block.material.map = texture;
                            block.material.needsUpdate = true;
                        });
                    }
                    
                    window.gridBlocks[`${blockData.x},${blockData.y},${blockData.z}`] = block;
                }
            });
        }

        // Import placed assets
        if (levelData.assets) {
            let maxAssetId = -1;
            levelData.assets.forEach(assetData => {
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
                
                if (assetData.id > maxAssetId) {
                    maxAssetId = assetData.id;
                }
            });
            
            if (window.assets) {
                window.assets.assetIdCounter = maxAssetId + 1;
            }
        }

        // Import action history
        if (levelData.actionHistory && window.actionHistory) {
            window.actionHistory.importHistory(levelData.actionHistory);
        }

        // Update UI
        if (window.blockTools) {
            window.blockTools.updateBlocksList();
        }

        if (window.actionHistory) {
            window.actionHistory.addAction(`Imported level`, {
                type: 'importLevel',
                blocksCount: levelData.blocks?.length || 0,
                assetsCount: levelData.assets?.length || 0
            });
        }
    }

    clearCurrentLevel() {
        // Clear blocks
        if (window.gridBlocks) {
            Object.keys(window.gridBlocks).forEach(key => {
                const block = window.gridBlocks[key];
                if (window.rendererManager) {
                    window.rendererManager.scene.remove(block);
                }
            });
            window.gridBlocks = {};
        }

        // Clear placed assets
        if (window.assets && window.assets.placedAssets) {
            window.assets.placedAssets.forEach(asset => {
                if (window.rendererManager) {
                    window.rendererManager.scene.remove(asset.model);
                }
            });
            window.assets.placedAssets = [];
            document.getElementById('placed-assets-list').innerHTML = '';
        }

        // Clear asset library
        if (window.assets && window.assets.loadedModels) {
            window.assets.loadedModels.forEach(model => {
                model.element.remove();
            });
            window.assets.loadedModels = [];
        }

        // Clear texture library
        if (window.assets && window.assets.loadedTextures) {
            window.assets.loadedTextures.forEach(texture => {
                texture.element.remove();
            });
            window.assets.loadedTextures = [];
        }

        // Clear UI lists
        document.getElementById('placed-blocks-list').innerHTML = '';
        document.getElementById('asset-list').innerHTML = '';
    }

    getRotationFromOrientation(orientation) {
        switch (orientation) {
            case 'east': return Math.PI / 2;
            case 'south': return Math.PI;
            case 'west': return -Math.PI / 2;
            case 'north':
            default: return 0;
        }
    }
}

// Initialize file manager
window.fileManager = new FileManager();

