class BlockTools {
    constructor() {
        this.selectedBlock = null;
        this.selectedPlacedAsset = null;
        this.initialBlockColor = null;
        this.fillStartPosition = null;
        this.init();
    }

    init() {
        this.setupBlockControls();
    }

    setupBlockControls() {
        // Block color changes
        document.getElementById('block-color').addEventListener('input', (e) => {
            if (this.selectedBlock) {
                if (this.initialBlockColor === null) {
                    this.initialBlockColor = this.selectedBlock.material.color.getHexString();
                }
                this.selectedBlock.material.color.set(e.target.value);
            }
        });

        document.getElementById('block-color').addEventListener('change', (e) => {
            if (this.selectedBlock && this.initialBlockColor !== null) {
                if (window.actionHistory) {
                    window.actionHistory.addAction(`Changed block color at ${this.selectedBlock.userData.key}`, {
                        type: 'changeBlockColor',
                        blockKey: this.selectedBlock.userData.key,
                        previousColor: this.initialBlockColor,
                        newColor: e.target.value.substring(1)
                    });
                }
                this.initialBlockColor = null;
            }
        });

        // Block orientation changes
        document.getElementById('block-orientation').addEventListener('change', (e) => {
            if (this.selectedBlock) {
                const previousOrientation = this.selectedBlock.userData.orientation;
                const newOrientation = e.target.value;
                this.selectedBlock.userData.orientation = newOrientation;
                
                const rotation = this.getRotationFromOrientation(newOrientation);
                this.selectedBlock.rotation.y = rotation;
                
                if (window.actionHistory) {
                    window.actionHistory.addAction(`Changed block orientation at ${this.selectedBlock.userData.key} from ${previousOrientation} to ${newOrientation}`, {
                        type: 'changeBlockOrientation',
                        blockKey: this.selectedBlock.userData.key,
                        previousOrientation,
                        newOrientation
                    });
                }
            }
        });

        // Block type changes
        document.getElementById('block-type').addEventListener('change', (e) => {
            if (this.selectedBlock) {
                const newType = e.target.value;
                const previousType = this.selectedBlock.userData.blockType;
                this.changeBlockType(this.selectedBlock, newType);
                
                if (window.actionHistory) {
                    window.actionHistory.addAction(`Changed block type at ${this.selectedBlock.userData.key} from ${previousType} to ${newType}`, {
                        type: 'changeBlockType',
                        blockKey: this.selectedBlock.userData.key,
                        previousType,
                        newType
                    });
                }
            }
        });
    }

    handleClick(event, mouse, camera) {
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, camera);

        if (window.uiControls.currentTool === 'color-dropper') {
            this.handleColorDropper(raycaster);
            return;
        }

        if (window.uiControls.currentTool === 'select-tool') {
            this.handleSelection(raycaster);
            return;
        }

        const groundIntersects = raycaster.intersectObjects([window.rendererManager.groundPlane, ...Object.values(window.gridBlocks || {})], true);
        
        if (groundIntersects.length > 0) {
            const intersect = groundIntersects[0];
            const gridPos = window.rendererManager.getGridPosition(intersect.point);
            const highestY = window.rendererManager.getHighestBlockAt(gridPos.x, gridPos.z);

            switch (window.uiControls.currentTool) {
                case 'place-block':
                    this.handlePlacement(gridPos, highestY);
                    break;
                case 'remove-block':
                    this.handleRemoval(gridPos, highestY);
                    break;
                case 'fill-mode':
                    this.handleFillStart(gridPos, highestY);
                    break;
            }
        }
    }

    handleColorDropper(raycaster) {
        const intersects = raycaster.intersectObjects(Object.values(window.gridBlocks || {}), true);
        if (intersects.length > 0) {
            const intersectedBlock = intersects[0].object;
            const hexColor = '#' + intersectedBlock.material.color.getHexString();
            document.getElementById('block-color').value = hexColor;
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Selected color ${hexColor} from block`, {
                    type: 'colorDropper',
                    color: hexColor
                });
            }
        }
    }

    handleSelection(raycaster) {
        const intersects = raycaster.intersectObjects([...Object.values(window.gridBlocks || {}), ...(window.assets?.placedAssets.map(a => a.model) || [])], true);
        
        let clickedBlock = null;
        let clickedAsset = null;

        if (intersects.length > 0) {
            const intersectedObject = intersects[0].object;
            
            // Check if it's a block
            for (const key in window.gridBlocks) {
                if (window.gridBlocks[key] === intersectedObject) {
                    clickedBlock = window.gridBlocks[key];
                    break;
                }
            }

            // Check if it's an asset
            if (!clickedBlock && window.assets) {
                const asset = window.assets.placedAssets.find(a => 
                    a.model === intersectedObject || a.model.children.includes(intersectedObject)
                );
                if (asset) {
                    clickedAsset = asset;
                }
            }
        }

        if (clickedBlock) {
            this.selectBlock(clickedBlock);
        } else if (clickedAsset) {
            this.selectPlacedAsset(clickedAsset.id);
        } else {
            this.clearSelection();
        }
    }

    handlePlacement(gridPos, highestY) {
        if (window.assets && window.assets.selectedModel) {
            // Place asset
            const position = new THREE.Vector3(gridPos.x, highestY + 0.5, gridPos.z);
            const asset = window.assets.placeAsset(position);
            
            if (asset && window.actionHistory) {
                window.actionHistory.addAction(`Placed asset at (${position.x}, ${position.y}, ${position.z})`, {
                    type: 'placeAsset',
                    assetData: {
                        id: asset.id,
                        url: asset.url,
                        name: asset.name,
                        position: position,
                        rotation: asset.model.rotation,
                        scale: asset.model.scale
                    }
                });
            }
        } else {
            // Place block
            const key = `${gridPos.x},${highestY + 0.5},${gridPos.z}`;
            if (!window.gridBlocks[key]) {
                const blockType = document.getElementById('block-type').value;
                const block = this.addBlock(new THREE.Vector3(gridPos.x, highestY + 0.5, gridPos.z), blockType);
                window.gridBlocks[key] = block;
                this.updateBlocksList();

                if (window.actionHistory) {
                    window.actionHistory.addAction(`Placed ${blockType} block at ${key}`, {
                        type: 'placeBlock',
                        key: key,
                        position: { x: gridPos.x, y: highestY + 0.5, z: gridPos.z },
                        blockType
                    });
                }
            }
        }
    }

    handleRemoval(gridPos, highestY) {
        const topBlockKey = `${gridPos.x},${highestY},${gridPos.z}`;
        if (window.gridBlocks[topBlockKey]) {
            const block = window.gridBlocks[topBlockKey];
            this.removeBlock(topBlockKey);
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Removed block at ${topBlockKey}`, {
                    type: 'removeBlock',
                    key: topBlockKey,
                    position: { x: gridPos.x, y: highestY, z: gridPos.z },
                    blockData: {
                        type: block.userData.blockType,
                        orientation: block.userData.orientation,
                        color: block.material.color.getHexString()
                    }
                });
            }
        }
    }

    handleFillStart(gridPos, highestY) {
        this.fillStartPosition = { x: gridPos.x, y: highestY + 0.5, z: gridPos.z };
    }

    performFill(gridPos) {
        if (!this.fillStartPosition) {
            this.fillStartPosition = { x: gridPos.x, y: gridPos.y, z: gridPos.z };
        }

        const fillWidth = parseInt(document.getElementById('fill-width').value) || 1;
        const fillHeight = parseInt(document.getElementById('fill-height').value) || 1;
        const fillDepth = parseInt(document.getElementById('fill-depth').value) || 1;
        const blockType = document.getElementById('block-type').value;

        const placedBlocks = [];
        
        for (let x = 0; x < fillWidth; x++) {
            for (let y = 0; y < fillHeight; y++) {
                for (let z = 0; z < fillDepth; z++) {
                    const blockX = this.fillStartPosition.x + x;
                    const blockY = this.fillStartPosition.y + y * 0.5;
                    const blockZ = this.fillStartPosition.z + z;
                    const key = `${blockX},${blockY},${blockZ}`;
                    
                    if (!window.gridBlocks[key]) {
                        const block = this.addBlock(new THREE.Vector3(blockX, blockY, blockZ), blockType);
                        window.gridBlocks[key] = block;
                        placedBlocks.push({ key, position: { x: blockX, y: blockY, z: blockZ } });
                    }
                }
            }
        }

        this.updateBlocksList();
        
        if (window.actionHistory) {
            window.actionHistory.addAction(`Fill operation: ${placedBlocks.length} blocks`, {
                type: 'fillBlocks',
                blocks: placedBlocks,
                blockType: blockType
            });
        }

        this.fillStartPosition = null;
    }

    addBlock(position, blockType = 'half') {
        let geometry;
        const orientation = document.getElementById('block-orientation').value;
        const rotation = this.getRotationFromOrientation(orientation);

        switch (blockType) {
            case 'full':
                geometry = new THREE.BoxGeometry(1, 1, 1);
                break;
            case 'stair':
                geometry = this.createStairGeometry();
                break;
            default:
                geometry = new THREE.BoxGeometry(1, 0.5, 1);
        }

        const material = new THREE.MeshPhongMaterial({
            color: document.getElementById('block-color').value
        });

        const block = new THREE.Mesh(geometry, material);
        block.userData.initialColor = material.color.getHexString();
        block.userData.blockType = blockType;
        block.userData.orientation = orientation;
        block.userData.key = `${position.x},${position.y},${position.z}`;

        const adjustedX = position.x + 0.5;
        const adjustedY = position.y + this.getBlockYOffset(blockType);
        const adjustedZ = position.z + 0.5;

        block.position.set(adjustedX, adjustedY, adjustedZ);
        block.rotation.y = rotation;
        block.castShadow = true;
        block.receiveShadow = true;

        if (window.rendererManager) {
            window.rendererManager.scene.add(block);
        }

        return block;
    }

    createStairGeometry() {
        const geometry = new THREE.BufferGeometry();
        
        // Define vertices for stair block (8 faces)
        const vertices = new Float32Array([
            // Bottom face (full square)
            -0.5, 0.0, -0.5,   0.5, 0.0, -0.5,   0.5, 0.0, 0.5,   -0.5, 0.0, 0.5,
            // Top back face (half height)
            -0.5, 0.25, -0.5,  0.5, 0.25, -0.5,  0.5, 0.25, 0.0,  -0.5, 0.25, 0.0,
            // Top front face (full height)
            -0.5, 0.5, 0.0,    0.5, 0.5, 0.0,    0.5, 0.5, 0.5,   -0.5, 0.5, 0.5,
            // Vertical step face
            -0.5, 0.25, 0.0,   0.5, 0.25, 0.0,   0.5, 0.5, 0.0,   -0.5, 0.5, 0.0
        ]);

        const indices = new Uint16Array([
            // Bottom face
            0, 1, 2,  0, 2, 3,
            // Back face
            4, 6, 5,  4, 7, 6,
            // Front face
            8, 9, 10,  8, 10, 11,
            // Left face
            0, 4, 7,  0, 7, 3,  3, 7, 8,  3, 8, 11,
            // Right face
            1, 5, 6,  1, 6, 2,  2, 6, 9,  2, 9, 10,
            // Step face
            12, 13, 14,  12, 14, 15,
            // Back wall
            4, 5, 1,  4, 1, 0,
            // Front wall
            10, 9, 13,  10, 13, 12
        ]);

        geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.computeVertexNormals();

        return geometry;
    }

    getBlockYOffset(blockType) {
        switch (blockType) {
            case 'full': return 0.5;
            case 'stair': return 0.25;
            case 'half':
            default: return 0.25;
        }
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

    changeBlockType(block, newType) {
        const position = block.position.clone();
        const color = block.material.color.clone();
        const orientation = block.userData.orientation;
        const key = block.userData.key;
        const texture = block.material.map;

        // Remove old block
        if (window.rendererManager) {
            window.rendererManager.scene.remove(block);
        }

        // Create new block with new type
        const newGeometry = this.getGeometryForType(newType);
        block.geometry.dispose();
        block.geometry = newGeometry;
        block.userData.blockType = newType;

        // Adjust position for new type
        const newYOffset = this.getBlockYOffset(newType);
        const originalYOffset = this.getBlockYOffset(block.userData.blockType || 'half');
        position.y += (newYOffset - originalYOffset);
        block.position.copy(position);

        // Restore material properties
        block.material.color.copy(color);
        if (texture) {
            block.material.map = texture;
        }

        // Re-add to scene
        if (window.rendererManager) {
            window.rendererManager.scene.add(block);
        }

        this.updateBlockOutline(block);
    }

    getGeometryForType(blockType) {
        switch (blockType) {
            case 'full':
                return new THREE.BoxGeometry(1, 1, 1);
            case 'stair':
                return this.createStairGeometry();
            case 'half':
            default:
                return new THREE.BoxGeometry(1, 0.5, 1);
        }
    }

    removeBlock(key) {
        const block = window.gridBlocks[key];
        if (block) {
            if (window.rendererManager) {
                window.rendererManager.scene.remove(block);
            }
            
            if (this.selectedBlock === block) {
                this.selectBlock(null);
            }
            
            delete window.gridBlocks[key];
            this.updateBlocksList();
        }
    }

    selectBlock(block) {
        // Clear asset selection
        if (this.selectedPlacedAsset) {
            this.deselectPlacedAsset();
        }

        if (this.selectedBlock === block) return;

        if (this.selectedBlock) {
            this.removeBlockOutline(this.selectedBlock);
        }

        this.selectedBlock = block;

        if (this.selectedBlock) {
            document.getElementById('block-color').value = '#' + this.selectedBlock.material.color.getHexString();
            document.getElementById('block-orientation').value = this.selectedBlock.userData.orientation || 'north';
            document.getElementById('block-type').value = this.selectedBlock.userData.blockType || 'half';
            this.addBlockOutline(this.selectedBlock);
        }

        this.updateBlocksList();
    }

    addBlockOutline(block) {
        if (block.userData.outline) {
            this.removeBlockOutline(block);
        }

        const geometry = block.geometry.clone();
        const edges = new THREE.EdgesGeometry(geometry);
        const outline = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({
            color: 0x0088ff,
            linewidth: 2
        }));

        outline.position.copy(block.position);
        outline.rotation.copy(block.rotation);
        outline.scale.set(1.02, 1.02, 1.02);

        if (window.rendererManager) {
            window.rendererManager.scene.add(outline);
        }

        block.userData.outline = outline;
    }

    removeBlockOutline(block) {
        if (block.userData.outline) {
            if (window.rendererManager) {
                window.rendererManager.scene.remove(block.userData.outline);
            }
            block.userData.outline = null;
        }
    }

    updateBlockOutline(block) {
        if (block.userData.outline) {
            this.removeBlockOutline(block);
            this.addBlockOutline(block);
        }
    }

    selectPlacedAsset(assetId) {
        const asset = window.assets?.getPlacedAssetById(assetId);
        if (asset) {
            // Clear block selection
            if (this.selectedBlock) {
                this.selectBlock(null);
            }

            if (this.selectedPlacedAsset) {
                this.deselectPlacedAsset();
            }

            this.selectedPlacedAsset = asset;
            
            // Add selection outline
            const helper = new THREE.BoxHelper(asset.model, 0xffff00);
            helper.name = 'selectionHelper';
            if (window.rendererManager) {
                window.rendererManager.scene.add(helper);
            }
            asset.helper = helper;

            // Highlight in UI
            if (asset.assetItem) {
                asset.assetItem.classList.add('selected-asset');
            }

            this.showAssetRotationUI(asset);
        }
    }

    deselectPlacedAsset() {
        if (this.selectedPlacedAsset) {
            if (this.selectedPlacedAsset.helper) {
                if (window.rendererManager) {
                    window.rendererManager.scene.remove(this.selectedPlacedAsset.helper);
                }
                this.selectedPlacedAsset.helper = null;
            }

            this.hideAssetRotationUI(this.selectedPlacedAsset);

            if (this.selectedPlacedAsset.assetItem) {
                this.selectedPlacedAsset.assetItem.classList.remove('selected-asset');
            }

            this.selectedPlacedAsset = null;
        }
    }

    showAssetRotationUI(asset) {
        const rotationUI = document.createElement('div');
        rotationUI.className = 'rotation-ui';

        const angles = [0, 45, 90, 135, 180, 225, 270, 315];
        angles.forEach(angle => {
            const button = document.createElement('button');
            button.className = 'rotation-button';
            button.innerHTML = this.getArrowIcon(angle);
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                this.rotateAssetToAngle(asset.id, angle);
            });
            rotationUI.appendChild(button);
        });

        const rotationControls = document.createElement('div');
        rotationControls.className = 'rotation-controls';

        ['X', 'Y', 'Z'].forEach(axis => {
            const axisControl = document.createElement('div');
            axisControl.className = 'rotation-axis';

            const label = document.createElement('span');
            label.textContent = axis;

            const slider = document.createElement('input');
            slider.type = 'range';
            slider.min = '0';
            slider.max = '360';
            slider.value = (asset.model.rotation[axis.toLowerCase()] * 180 / Math.PI) % 360;

            const numberInput = document.createElement('input');
            numberInput.type = 'number';
            numberInput.min = '0';
            numberInput.max = '360';
            numberInput.value = slider.value;
            numberInput.step = '1';

            slider.addEventListener('input', (e) => {
                numberInput.value = e.target.value;
                const radians = e.target.value * Math.PI / 180;
                asset.model.rotation[axis.toLowerCase()] = radians;
                if (asset.helper) {
                    asset.helper.update();
                }
            });

            numberInput.addEventListener('input', (e) => {
                slider.value = e.target.value;
                const radians = e.target.value * Math.PI / 180;
                asset.model.rotation[axis.toLowerCase()] = radians;
                if (asset.helper) {
                    asset.helper.update();
                }
            });

            axisControl.appendChild(label);
            axisControl.appendChild(slider);
            axisControl.appendChild(numberInput);
            rotationControls.appendChild(axisControl);
        });

        rotationUI.appendChild(rotationControls);
        if (asset.assetItem) {
            asset.assetItem.appendChild(rotationUI);
        }
        asset.rotationUI = rotationUI;
    }

    hideAssetRotationUI(asset) {
        if (asset.rotationUI && asset.assetItem) {
            asset.assetItem.removeChild(asset.rotationUI);
            asset.rotationUI = null;
        }
    }

    rotateAssetToAngle(assetId, angle) {
        const asset = window.assets?.getPlacedAssetById(assetId);
        if (asset) {
            const previousRotation = asset.model.rotation.y;
            asset.model.rotation.y = angle * Math.PI / 180;
            
            if (asset.helper) {
                asset.helper.update();
            }

            if (window.actionHistory) {
                window.actionHistory.addAction(`Rotated asset ${assetId} to ${angle} degrees`, {
                    type: 'rotateAsset',
                    assetId: assetId,
                    previousRotation: previousRotation,
                    newRotation: asset.model.rotation.y
                });
            }
        }
    }

    getArrowIcon(angle) {
        return `<span class="arrow-icon" style="transform: rotate(${angle}deg);">&#9650;</span>`;
    }

    deleteSelectedAsset() {
        if (this.selectedPlacedAsset && window.assets) {
            window.assets.deletePlacedAsset(this.selectedPlacedAsset.id);
            this.selectedPlacedAsset = null;
        }
    }

    deleteSelectedBlock() {
        if (this.selectedBlock) {
            const key = this.selectedBlock.userData.key;
            this.removeBlock(key);
            
            if (window.actionHistory) {
                window.actionHistory.addAction(`Deleted selected block at ${key}`, {
                    type: 'removeBlock',
                    key: key
                });
            }
        }
    }

    clearSelection() {
        this.selectBlock(null);
        this.deselectPlacedAsset();
    }

    updateBlocksList() {
        const blocksList = document.getElementById('placed-blocks-list');
        const scrollTop = blocksList.scrollTop;
        blocksList.innerHTML = '';

        Object.entries(window.gridBlocks || {}).forEach(([key, block]) => {
            const blockItem = document.createElement('div');
            blockItem.className = 'block-item';

            if (this.selectedBlock && this.selectedBlock.userData.key === key) {
                blockItem.classList.add('selected-block');
            }

            const [x, y, z] = key.split(',').map(Number);
            blockItem.textContent = `${block.userData.blockType || 'half'} Block at (${x}, ${y}, ${z}) facing ${block.userData.orientation || 'north'}`;

            blockItem.addEventListener('click', () => {
                this.selectBlock(block);
            });

            blocksList.appendChild(blockItem);
        });

        blocksList.scrollTop = scrollTop;
    }
}

// Initialize block tools
window.blockTools = new BlockTools();

