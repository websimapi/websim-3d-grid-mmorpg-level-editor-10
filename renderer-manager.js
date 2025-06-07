class RendererManager {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.groundPlane = null;
        this.gridHelper = null;
        this.placementPreview = null;
        this.modelPreview = null;
        this.fillPreview = [];
        this.selectedBlockOutline = null;
        this.selectedAssetOutline = null;
        this.currentTool = 'place-block';
        this.debugInfo = {
            mousePosition: { x: 0, y: 0 },
            normalizedMouse: { x: 0, y: 0 },
            raycastHit: null,
            gridPosition: null,
            cameraPosition: null,
            lastAction: null
        };
    }

    init() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        
        document.getElementById('grid-container').appendChild(this.renderer.domElement);

        this.camera.position.set(0, 32, 32);
        this.camera.lookAt(new THREE.Vector3(0, 0, 0));

        this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.enabled = false; // Will be enabled based on tool

        this.setupLighting();
        this.setupGround();
        this.setupPreview();
        this.setupEventListeners();
    }

    setupLighting() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(10, 20, 10);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        this.scene.add(directionalLight);
    }

    setupGround() {
        const groundGeometry = new THREE.PlaneGeometry(32, 32);
        const groundMaterial = new THREE.MeshBasicMaterial({
            visible: false,
            side: THREE.DoubleSide
        });
        this.groundPlane = new THREE.Mesh(groundGeometry, groundMaterial);
        this.groundPlane.rotation.x = -Math.PI / 2;
        this.groundPlane.position.set(0, 0, 0);
        this.scene.add(this.groundPlane);

        this.gridHelper = new THREE.GridHelper(32, 32);
        this.gridHelper.position.set(0, 0, 0);
        this.scene.add(this.gridHelper);
    }

    setupPreview() {
        const previewGeometry = new THREE.BoxGeometry(1, 0.5, 1);
        const previewMaterial = new THREE.MeshBasicMaterial({
            color: 0x00ff00,
            transparent: true,
            opacity: 0.5,
            wireframe: true
        });
        this.placementPreview = new THREE.Mesh(previewGeometry, previewMaterial);
        this.placementPreview.visible = false;
        this.scene.add(this.placementPreview);
    }

    setupEventListeners() {
        this.renderer.domElement.addEventListener('mousemove', this.onMouseMove.bind(this));
        this.renderer.domElement.addEventListener('click', this.onMouseClick.bind(this));
        this.renderer.domElement.addEventListener('contextmenu', this.onRightClick.bind(this));
        window.addEventListener('resize', this.onWindowResize.bind(this));
        
        // Prevent click when dragging
        let mouseDownTime = 0;
        let mouseDownPos = { x: 0, y: 0 };
        
        this.renderer.domElement.addEventListener('mousedown', (e) => {
            mouseDownTime = Date.now();
            mouseDownPos = { x: e.clientX, y: e.clientY };
        });
        
        this.renderer.domElement.addEventListener('mouseup', (e) => {
            const timeDiff = Date.now() - mouseDownTime;
            const posDiff = Math.abs(e.clientX - mouseDownPos.x) + Math.abs(e.clientY - mouseDownPos.y);
            
            // Only allow click if mouse hasn't moved much and wasn't held down long
            if (timeDiff < 200 && posDiff < 5) {
                // This is a valid click
                this.handleClick(e);
            }
        });
    }

    onMouseMove(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.debugInfo.mousePosition = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };

        this.mouse.x = (event.clientX - rect.left) / rect.width * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.debugInfo.normalizedMouse = {
            x: this.mouse.x,
            y: this.mouse.y
        };

        this.debugInfo.cameraPosition = {
            x: this.camera.position.x.toFixed(2),
            y: this.camera.position.y.toFixed(2),
            z: this.camera.position.z.toFixed(2)
        };

        this.updatePreview();
        this.updateDebugInfo();
    }

    onMouseClick(event) {
        // This will be overridden by the click prevention system
    }

    handleClick(event) {
        if (this.currentTool === 'hand-tool') return;
        
        // Handle tool-specific clicks
        if (window.blockTools) {
            window.blockTools.handleClick(event, this.mouse, this.camera);
        }
    }

    onRightClick(event) {
        event.preventDefault();
        
        // Switch to remove tool on right click
        if (this.currentTool === 'place-block') {
            this.setTool('remove-block');
            document.getElementById('remove-block').classList.add('active');
            document.getElementById('place-block').classList.remove('active');
            
            // Handle the removal immediately
            setTimeout(() => {
                if (window.blockTools) {
                    window.blockTools.handleClick(event, this.mouse, this.camera);
                }
                
                // Switch back to place tool
                this.setTool('place-block');
                document.getElementById('place-block').classList.add('active');
                document.getElementById('remove-block').classList.remove('active');
            }, 50);
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    updatePreview() {
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects([this.groundPlane, ...Object.values(window.gridBlocks || {})], true);

        if (intersects.length > 0) {
            const intersect = intersects[0];
            this.debugInfo.raycastHit = {
                point: {
                    x: intersect.point.x.toFixed(2),
                    y: intersect.point.y.toFixed(2),
                    z: intersect.point.z.toFixed(2)
                }
            };

            const gridPos = this.getGridPosition(intersect.point);
            this.debugInfo.gridPosition = gridPos;

            this.updateToolPreview(gridPos);
        } else {
            this.debugInfo.raycastHit = null;
            this.debugInfo.gridPosition = null;
            this.hideAllPreviews();
        }
    }

    updateToolPreview(gridPos) {
        const highestY = this.getHighestBlockAt(gridPos.x, gridPos.z);

        switch (this.currentTool) {
            case 'place-block':
                this.showPlacementPreview(gridPos, highestY);
                break;
            case 'remove-block':
                this.showRemovalPreview(gridPos, highestY);
                break;
            case 'fill-mode':
                this.showFillPreview(gridPos, highestY);
                break;
            case 'color-dropper':
                this.showDropperPreview(gridPos, highestY);
                break;
            default:
                this.hideAllPreviews();
        }
    }

    showPlacementPreview(gridPos, highestY) {
        if (window.assets && window.assets.selectedModel) {
            this.showModelPreview(gridPos, highestY);
        } else {
            this.showBlockPreview(gridPos, highestY);
        }
    }

    showModelPreview(gridPos, highestY) {
        if (this.modelPreview) this.modelPreview.visible = false;
        
        if (!this.modelPreview && window.assets.selectedModel) {
            this.modelPreview = window.assets.selectedModel.clone();
            this.modelPreview.traverse(child => {
                if (child.material) {
                    child.material = child.material.clone();
                    child.material.transparent = true;
                    child.material.opacity = 0.5;
                }
            });
            this.scene.add(this.modelPreview);
        }

        if (this.modelPreview) {
            const yOffset = window.assets.selectedModel.userData.yOffset || 0;
            this.modelPreview.position.set(
                Math.floor(gridPos.x) + 0.5,
                highestY + 0.5 - yOffset,
                Math.floor(gridPos.z) + 0.5
            );
            this.modelPreview.visible = true;
        }

        this.placementPreview.visible = false;
    }

    showBlockPreview(gridPos, highestY) {
        if (this.modelPreview) this.modelPreview.visible = false;
        
        this.placementPreview.visible = true;
        this.placementPreview.material.color.set(0x00ff00);
        this.placementPreview.position.set(
            gridPos.x + 0.5,
            highestY + 0.75,
            gridPos.z + 0.5
        );
    }

    showRemovalPreview(gridPos, highestY) {
        if (this.modelPreview) this.modelPreview.visible = false;
        
        const key = `${gridPos.x},${highestY},${gridPos.z}`;
        if (window.gridBlocks && window.gridBlocks[key]) {
            this.placementPreview.visible = true;
            this.placementPreview.material.color.set(0xff0000);
            this.placementPreview.position.set(
                gridPos.x + 0.5,
                highestY + 0.25,
                gridPos.z + 0.5
            );
        } else {
            this.placementPreview.visible = false;
        }
    }

    showFillPreview(gridPos, highestY) {
        if (this.modelPreview) this.modelPreview.visible = false;
        this.placementPreview.visible = false;
        
        // Clear existing fill preview
        this.clearFillPreview();
        
        const fillWidth = parseInt(document.getElementById('fill-width').value) || 1;
        const fillHeight = parseInt(document.getElementById('fill-height').value) || 1;
        const fillDepth = parseInt(document.getElementById('fill-depth').value) || 1;
        
        for (let x = 0; x < fillWidth; x++) {
            for (let y = 0; y < fillHeight; y++) {
                for (let z = 0; z < fillDepth; z++) {
                    const previewGeometry = new THREE.BoxGeometry(1, 0.5, 1);
                    const previewMaterial = new THREE.MeshBasicMaterial({
                        color: 0x00ff00,
                        transparent: true,
                        opacity: 0.3
                    });
                    const preview = new THREE.Mesh(previewGeometry, previewMaterial);
                    preview.position.set(
                        gridPos.x + x + 0.5,
                        highestY + y * 0.5 + 0.75,
                        gridPos.z + z + 0.5
                    );
                    this.scene.add(preview);
                    this.fillPreview.push(preview);
                }
            }
        }
    }

    showDropperPreview(gridPos, highestY) {
        if (this.modelPreview) this.modelPreview.visible = false;
        
        const key = `${gridPos.x},${highestY},${gridPos.z}`;
        if (window.gridBlocks && window.gridBlocks[key]) {
            this.placementPreview.visible = true;
            this.placementPreview.material.color.set(0x00ff00);
            this.placementPreview.position.set(
                gridPos.x + 0.5,
                highestY + 0.25,
                gridPos.z + 0.5
            );
        } else {
            this.placementPreview.visible = false;
        }
    }

    hideAllPreviews() {
        if (this.placementPreview) this.placementPreview.visible = false;
        if (this.modelPreview) this.modelPreview.visible = false;
        this.clearFillPreview();
    }

    clearFillPreview() {
        this.fillPreview.forEach(preview => this.scene.remove(preview));
        this.fillPreview = [];
    }

    getGridPosition(point) {
        return {
            x: Math.floor(point.x),
            z: Math.floor(point.z)
        };
    }

    getHighestBlockAt(x, z) {
        let maxY = -0.5;
        
        if (window.gridBlocks) {
            for (let key in window.gridBlocks) {
                const [bx, by, bz] = key.split(',').map(Number);
                if (Math.floor(bx) === Math.floor(x) && Math.floor(bz) === Math.floor(z)) {
                    maxY = Math.max(maxY, by);
                }
            }
        }
        
        if (window.placedAssets) {
            window.placedAssets.forEach(asset => {
                const pos = asset.model.position;
                if (Math.floor(pos.x - 0.5) === Math.floor(x) && Math.floor(pos.z - 0.5) === Math.floor(z)) {
                    maxY = Math.max(maxY, pos.y - 0.25);
                }
            });
        }
        
        return maxY;
    }

    setTool(toolName) {
        this.currentTool = toolName;
        
        // Enable/disable camera controls based on tool
        if (toolName === 'hand-tool') {
            this.controls.enabled = true;
        } else {
            this.controls.enabled = false;
        }
        
        this.hideAllPreviews();
    }

    updateDebugInfo() {
        if (window.updateDebugInfo) {
            window.updateDebugInfo(this.debugInfo);
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        if (this.controls.enabled) {
            this.controls.update();
        }
        
        this.renderer.render(this.scene, this.camera);
    }
}

// Initialize global renderer manager
window.rendererManager = new RendererManager();

