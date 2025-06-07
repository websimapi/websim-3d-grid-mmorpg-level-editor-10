class AssetsManager {
    constructor() {
        this.loadedModels = [];
        this.loadedTextures = [];
        this.selectedModel = null;
        this.selectedTexture = null;
        this.placedAssets = [];
        this.selectedPlacedAsset = null;
        this.assetIdCounter = 0;
        this.loader = new THREE.GLTFLoader();
        this.init();
    }

    init() {
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Model upload
        document.getElementById('load-model').addEventListener('click', () => {
            document.getElementById('model-input').click();
        });

        document.getElementById('model-input').addEventListener('change', (event) => {
            if (event.target.files.length > 0) {
                this.uploadModel(event.target.files[0]);
                event.target.value = '';
            }
        });

        // Texture upload
        document.getElementById('load-texture').addEventListener('click', () => {
            document.getElementById('texture-input').click();
        });

        document.getElementById('texture-input').addEventListener('change', (event) => {
            if (event.target.files.length > 0) {
                this.uploadTexture(event.target.files[0]);
                event.target.value = '';
            }
        });

        // Import file handling
        document.getElementById('import-input').addEventListener('change', (event) => {
            if (event.target.files.length > 0) {
                if (window.fileManager) {
                    window.fileManager.importLevel(event.target.files[0]);
                }
                event.target.value = '';
            }
        });
    }

    async uploadModel(file) {
        try {
            const url = await websim.upload(file);
            const name = file.name;
            this.loadModelFromURL(url, name);
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Uploaded model: ${name}`, {
                    type: 'uploadModel',
                    url: url,
                    name: name
                });
            }
        } catch (error) {
            console.error('Error uploading model:', error);
            if (window.rendererManager) {
                window.rendererManager.debugInfo.lastAction = `Error uploading model: ${error.message}`;
            }
        }
    }

    async uploadTexture(file) {
        try {
            const url = await websim.upload(file);
            const name = file.name;
            this.addTextureToLibrary(url, name);
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Uploaded texture: ${name}`, {
                    type: 'uploadTexture',
                    url: url,
                    name: name
                });
            }
        } catch (error) {
            console.error('Error uploading texture:', error);
            if (window.rendererManager) {
                window.rendererManager.debugInfo.lastAction = `Error uploading texture: ${error.message}`;
            }
        }
    }

    loadModelFromURL(url, name, defaultRotation = { x: 0, y: 0, z: 0 }) {
        if (this.loadedModels.some(model => model.url === url)) {
            return;
        }

        this.loader.load(url, (gltf) => {
            const model = gltf.scene;
            
            // Calculate bounding box for proper positioning
            const box = new THREE.Box3().setFromObject(model);
            model.userData.yOffset = box.min.y;
            model.userData.url = url;
            model.userData.name = name;
            model.rotation.set(defaultRotation.x || 0, defaultRotation.y || 0, defaultRotation.z || 0);

            const assetItem = this.createAssetItem(model, url, name);
            document.getElementById('asset-list').appendChild(assetItem);

            this.loadedModels.push({
                model: model,
                url: url,
                name: name,
                element: assetItem
            });

            if (window.rendererManager) {
                window.rendererManager.debugInfo.lastAction = `Loaded model: ${name}`;
            }
        }, undefined, (error) => {
            console.error('Error loading model:', error);
            if (window.rendererManager) {
                window.rendererManager.debugInfo.lastAction = `Error loading model: ${error.message}`;
            }
        });
    }

    createAssetItem(model, url, name) {
        const assetItem = document.createElement('div');
        assetItem.className = 'asset-item';

        // Asset name with rename functionality
        const nameDiv = document.createElement('div');
        nameDiv.className = 'asset-name';
        nameDiv.textContent = name;
        nameDiv.style.cursor = 'pointer';
        nameDiv.addEventListener('dblclick', () => {
            this.enableRename(nameDiv, model, url);
        });

        // Default rotation controls
        const rotationControls = this.createRotationControls(model);

        // Delete button
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-asset-btn';
        deleteBtn.innerHTML = '×';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.deleteAsset(url);
        });

        assetItem.appendChild(nameDiv);
        assetItem.appendChild(rotationControls);
        assetItem.appendChild(deleteBtn);

        // Click to select
        assetItem.addEventListener('click', () => {
            this.selectModel(model);
        });

        return assetItem;
    }

    createRotationControls(model) {
        const container = document.createElement('div');
        container.className = 'default-rotation-controls';

        const label = document.createElement('div');
        label.className = 'rotation-label';
        label.textContent = 'Default Rotation';
        container.appendChild(label);

        ['X', 'Y', 'Z'].forEach(axis => {
            const axisControl = document.createElement('div');
            axisControl.className = 'rotation-axis';

            const axisLabel = document.createElement('span');
            axisLabel.textContent = axis;

            const slider = document.createElement('input');
            slider.type = 'range';
            slider.min = '0';
            slider.max = '360';
            slider.value = (model.rotation[axis.toLowerCase()] * 180 / Math.PI) % 360;

            const numberInput = document.createElement('input');
            numberInput.type = 'number';
            numberInput.min = '0';
            numberInput.max = '360';
            numberInput.value = slider.value;
            numberInput.step = '1';

            const updateRotation = () => {
                const radians = numberInput.value * Math.PI / 180;
                model.rotation[axis.toLowerCase()] = radians;
                
                // Update model preview if active
                if (window.rendererManager && window.rendererManager.modelPreview) {
                    window.rendererManager.modelPreview.rotation[axis.toLowerCase()] = radians;
                }
            };

            slider.addEventListener('input', (e) => {
                numberInput.value = e.target.value;
                updateRotation();
            });

            numberInput.addEventListener('input', (e) => {
                slider.value = e.target.value;
                updateRotation();
            });

            axisControl.appendChild(axisLabel);
            axisControl.appendChild(slider);
            axisControl.appendChild(numberInput);
            container.appendChild(axisControl);
        });

        return container;
    }

    enableRename(nameDiv, model, url) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'asset-rename-input';
        input.value = nameDiv.textContent;
        
        nameDiv.style.display = 'none';
        nameDiv.parentNode.insertBefore(input, nameDiv);
        input.focus();
        input.select();

        const finishRename = () => {
            const newName = input.value.trim() || nameDiv.textContent;
            nameDiv.textContent = newName;
            model.userData.name = newName;
            
            // Update in loadedModels array
            const modelData = this.loadedModels.find(m => m.url === url);
            if (modelData) {
                modelData.name = newName;
            }
            
            nameDiv.style.display = 'block';
            input.remove();
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Renamed asset to: ${newName}`, {
                    type: 'renameAsset',
                    url: url,
                    newName: newName
                });
            }
        };

        input.addEventListener('blur', finishRename);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                finishRename();
            } else if (e.key === 'Escape') {
                nameDiv.style.display = 'block';
                input.remove();
            }
        });
    }

    deleteAsset(url) {
        const index = this.loadedModels.findIndex(model => model.url === url);
        if (index !== -1) {
            const model = this.loadedModels[index];
            model.element.remove();
            this.loadedModels.splice(index, 1);
            
            if (this.selectedModel && this.selectedModel.userData.url === url) {
                this.clearModelSelection();
            }
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Deleted asset: ${model.name}`, {
                    type: 'deleteAssetFromLibrary',
                    url: url,
                    name: model.name
                });
            }
        }
    }

    selectModel(model) {
        // Clear previous selection
        document.querySelectorAll('.asset-item').forEach(item => {
            item.classList.remove('selected-asset');
        });

        // Clear model preview
        if (window.rendererManager && window.rendererManager.modelPreview) {
            window.rendererManager.scene.remove(window.rendererManager.modelPreview);
            window.rendererManager.modelPreview = null;
        }

        this.selectedModel = model;
        
        // Highlight selected asset
        const assetItem = this.loadedModels.find(m => m.model === model)?.element;
        if (assetItem) {
            assetItem.classList.add('selected-asset');
        }

        // Switch to place tool and show preview
        document.querySelectorAll('.tool-button').forEach(btn => btn.classList.remove('active'));
        document.getElementById('place-block').classList.add('active');
        
        if (window.rendererManager) {
            window.rendererManager.setTool('place-block');
        }

        if (window.uiControls) {
            window.uiControls.currentTool = 'place-block';
        }
    }

    clearModelSelection() {
        this.selectedModel = null;
        document.querySelectorAll('.asset-item').forEach(item => {
            item.classList.remove('selected-asset');
        });
        
        if (window.rendererManager && window.rendererManager.modelPreview) {
            window.rendererManager.scene.remove(window.rendererManager.modelPreview);
            window.rendererManager.modelPreview = null;
        }
    }

    addTextureToLibrary(url, name) {
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(url, (texture) => {
            texture.userData = { url: url };

            const assetItem = document.createElement('div');
            assetItem.className = 'asset-item';

            // Asset name with rename functionality
            const nameDiv = document.createElement('div');
            nameDiv.className = 'asset-name';
            nameDiv.textContent = `${name} (Texture)`;
            nameDiv.style.cursor = 'pointer';
            nameDiv.addEventListener('dblclick', () => {
                this.enableTextureRename(nameDiv, url);
            });

            // Texture preview
            const img = document.createElement('img');
            img.src = url;
            img.style.maxWidth = '100%';
            img.style.height = '100px';
            img.style.objectFit = 'contain';
            img.style.marginTop = '10px';

            // Delete button
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-asset-btn';
            deleteBtn.innerHTML = '×';
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deleteTexture(url);
            });

            assetItem.appendChild(nameDiv);
            assetItem.appendChild(img);
            assetItem.appendChild(deleteBtn);

            // Click to apply texture
            assetItem.addEventListener('click', () => {
                this.applyTexture(texture, url, name);
            });

            document.getElementById('asset-list').appendChild(assetItem);

            this.loadedTextures.push({
                url: url,
                name: name,
                texture: texture,
                element: assetItem
            });

            if (window.rendererManager) {
                window.rendererManager.debugInfo.lastAction = `Added texture to library: ${name}`;
            }
        });
    }

    enableTextureRename(nameDiv, url) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'asset-rename-input';
        input.value = nameDiv.textContent.replace(' (Texture)', '');
        
        nameDiv.style.display = 'none';
        nameDiv.parentNode.insertBefore(input, nameDiv);
        input.focus();
        input.select();

        const finishRename = () => {
            const newName = input.value.trim() || nameDiv.textContent.replace(' (Texture)', '');
            nameDiv.textContent = `${newName} (Texture)`;
            
            // Update in loadedTextures array
            const textureData = this.loadedTextures.find(t => t.url === url);
            if (textureData) {
                textureData.name = newName;
            }
            
            nameDiv.style.display = 'block';
            input.remove();
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Renamed texture to: ${newName}`, {
                    type: 'renameTexture',
                    url: url,
                    newName: newName
                });
            }
        };

        input.addEventListener('blur', finishRename);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                finishRename();
            } else if (e.key === 'Escape') {
                nameDiv.style.display = 'block';
                input.remove();
            }
        });
    }

    deleteTexture(url) {
        const index = this.loadedTextures.findIndex(texture => texture.url === url);
        if (index !== -1) {
            const texture = this.loadedTextures[index];
            texture.element.remove();
            this.loadedTextures.splice(index, 1);
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Deleted texture: ${texture.name}`, {
                    type: 'deleteTextureFromLibrary',
                    url: url,
                    name: texture.name
                });
            }
        }
    }

    applyTexture(texture, url, name) {
        if (window.blockTools) {
            if (window.blockTools.selectedPlacedAsset) {
                this.applyTextureToAsset(window.blockTools.selectedPlacedAsset, texture, url, name);
            } else if (window.blockTools.selectedBlock) {
                this.applyTextureToBlock(window.blockTools.selectedBlock, texture, url, name);
            } else {
                // Store selected texture for application
                this.selectedTexture = { texture, url, name };
                alert('Select a block or asset to apply the texture to.');
            }
        }
    }

    applyTextureToAsset(asset, texture, url, name) {
        const previousMaterials = [];
        
        asset.model.traverse((child) => {
            if (child.material) {
                previousMaterials.push({
                    object: child,
                    texture: child.material.map,
                    color: child.material.color.getHexString()
                });
                
                child.material.map = texture;
                child.material.needsUpdate = true;
            }
        });

        if (window.actionHistory) {
            window.actionHistory.addAction(`Applied texture ${name} to asset ${asset.id}`, {
                type: 'applyAssetTexture',
                assetId: asset.id,
                textureUrl: url,
                textureName: name,
                previousMaterials: previousMaterials
            });
        }

        if (window.rendererManager) {
            window.rendererManager.debugInfo.lastAction = `Applied texture ${name} to asset ${asset.id}`;
        }
    }

    applyTextureToBlock(block, texture, url, name) {
        const previousTexture = block.material.map;
        const previousColor = block.material.color.getHexString();
        
        block.material.map = texture;
        block.material.needsUpdate = true;

        if (window.actionHistory) {
            window.actionHistory.addAction(`Applied texture ${name} to block at ${block.userData.key}`, {
                type: 'applyTexture',
                blockKey: block.userData.key,
                textureUrl: url,
                textureName: name,
                previousTexture: previousTexture,
                previousColor: previousColor
            });
        }

        if (window.rendererManager) {
            window.rendererManager.debugInfo.lastAction = `Applied texture ${name} to block at ${block.userData.key}`;
        }
    }

    placeAsset(position) {
        if (!this.selectedModel) return null;

        const clone = this.selectedModel.clone();
        clone.rotation.copy(this.selectedModel.rotation);
        
        const yOffset = this.selectedModel.userData.yOffset || 0;
        clone.position.set(
            Math.floor(position.x) + 0.5,
            position.y - yOffset,
            Math.floor(position.z) + 0.5
        );
        
        clone.userData.url = this.selectedModel.userData.url;
        clone.userData.name = this.selectedModel.userData.name;
        
        if (window.rendererManager) {
            window.rendererManager.scene.add(clone);
        }

        const assetId = this.assetIdCounter++;
        const assetData = {
            id: assetId,
            model: clone,
            position: clone.position.clone(),
            url: this.selectedModel.userData.url,
            name: this.selectedModel.userData.name,
            type: 'scene object'
        };

        this.placedAssets.push(assetData);
        this.addPlacedAssetToList(assetData);

        return assetData;
    }

    addPlacedAssetToList(assetData) {
        const placedAssetsList = document.getElementById('placed-assets-list');
        const assetItem = document.createElement('div');
        assetItem.className = 'asset-item';

        const nameDiv = document.createElement('div');
        nameDiv.className = 'asset-name';
        nameDiv.textContent = `${assetData.name} (ID: ${assetData.id})`;

        const typeSelect = document.createElement('select');
        typeSelect.className = 'asset-type-select';
        ['scene object', 'player', 'npc', 'texture'].forEach(type => {
            const option = document.createElement('option');
            option.value = type;
            option.textContent = type.charAt(0).toUpperCase() + type.slice(1);
            typeSelect.appendChild(option);
        });
        typeSelect.value = assetData.type || 'scene object';

        typeSelect.addEventListener('change', (e) => {
            const newType = e.target.value;
            const oldType = assetData.type || 'scene object';
            assetData.type = newType;
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Changed asset ${assetData.id} type from ${oldType} to ${newType}`, {
                    type: 'changeAssetType',
                    assetId: assetData.id,
                    previousType: oldType,
                    newType: newType
                });
            }
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-asset-btn';
        deleteBtn.innerHTML = '×';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.deletePlacedAsset(assetData.id);
        });

        assetItem.appendChild(nameDiv);
        assetItem.appendChild(typeSelect);
        assetItem.appendChild(deleteBtn);

        nameDiv.addEventListener('click', () => {
            if (window.blockTools) {
                window.blockTools.selectPlacedAsset(assetData.id);
            }
        });

        placedAssetsList.appendChild(assetItem);
        
        assetData.assetItem = assetItem;
        assetData.typeSelect = typeSelect;
    }

    deletePlacedAsset(assetId) {
        const assetIndex = this.placedAssets.findIndex(asset => asset.id === assetId);
        if (assetIndex !== -1) {
            const asset = this.placedAssets[assetIndex];
            
            if (window.rendererManager) {
                window.rendererManager.scene.remove(asset.model);
            }
            
            if (asset.assetItem && asset.assetItem.parentNode) {
                asset.assetItem.parentNode.removeChild(asset.assetItem);
            }
            
            this.placedAssets.splice(assetIndex, 1);
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Deleted asset ${assetId}`, {
                    type: 'deleteAsset',
                    assetData: {
                        id: asset.id,
                        url: asset.url,
                        name: asset.name,
                        type: asset.type,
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
                    }
                });
            }
        }
    }

    getPlacedAssetById(assetId) {
        return this.placedAssets.find(asset => asset.id === assetId);
    }
}

// Initialize assets manager
window.assets = new AssetsManager();

