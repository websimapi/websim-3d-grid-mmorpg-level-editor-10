class UIControls {
    constructor() {
        this.toolbarVisible = true;
        this.currentTool = 'place-block';
        this.fillMode = false;
        this.init();
    }

    init() {
        this.setupToolButtons();
        this.setupSectionToggles();
        this.setupMenuToggle();
        this.setupKeyboardShortcuts();
        this.setupFillControls();
        this.setupTextureGeneration();
        this.loadUIState();
    }

    setupToolButtons() {
        const toolButtons = document.querySelectorAll('.tool-button');
        toolButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                this.handleToolClick(button.id, e);
            });
        });

        // Set default active tool
        document.getElementById('place-block').classList.add('active');
    }

    handleToolClick(toolId, event) {
        // Handle non-tool buttons
        if (['export-json', 'import-json', 'undo-action', 'redo-action'].includes(toolId)) {
            this.handleActionButton(toolId);
            return;
        }

        if (toolId === 'fill-mode') {
            this.toggleFillMode();
            return;
        }

        if (toolId === 'generate-texture') {
            document.getElementById('texture-generation-modal').style.display = 'block';
            return;
        }

        // Handle tool selection
        document.querySelectorAll('.tool-button').forEach(btn => {
            if (!['export-json', 'import-json', 'undo-action', 'redo-action', 'fill-mode', 'generate-texture'].includes(btn.id)) {
                btn.classList.remove('active');
            }
        });

        event.target.classList.add('active');
        this.currentTool = toolId;

        // Update renderer tool
        if (window.rendererManager) {
            window.rendererManager.setTool(toolId);
        }

        // Clear selections when switching tools
        if (!toolId.includes('select-tool')) {
            if (window.blockTools) {
                window.blockTools.clearSelection();
            }
        }

        // Handle asset selection
        if (toolId !== 'place-block') {
            if (window.assets) {
                window.assets.clearModelSelection();
            }
        }
    }

    handleActionButton(actionId) {
        switch (actionId) {
            case 'export-json':
                if (window.fileManager) {
                    window.fileManager.exportLevel();
                }
                break;
            case 'import-json':
                document.getElementById('import-input').click();
                break;
            case 'undo-action':
                if (window.actionHistory) {
                    window.actionHistory.undo();
                }
                break;
            case 'redo-action':
                if (window.actionHistory) {
                    window.actionHistory.redo();
                }
                break;
        }
    }

    toggleFillMode() {
        this.fillMode = !this.fillMode;
        const fillButton = document.getElementById('fill-mode');
        const fillControls = document.getElementById('fill-controls');

        if (this.fillMode) {
            fillButton.classList.add('active');
            fillControls.style.display = 'block';
            this.currentTool = 'fill-mode';
            
            if (window.rendererManager) {
                window.rendererManager.setTool('fill-mode');
            }
        } else {
            fillButton.classList.remove('active');
            fillControls.style.display = 'none';
            this.currentTool = 'place-block';
            
            if (window.rendererManager) {
                window.rendererManager.setTool('place-block');
            }
            
            document.getElementById('place-block').classList.add('active');
        }
    }

    setupFillControls() {
        document.getElementById('confirm-fill').addEventListener('click', () => {
            this.handleFillConfirm();
        });

        document.getElementById('cancel-fill').addEventListener('click', () => {
            this.toggleFillMode();
        });
    }

    handleFillConfirm() {
        if (window.blockTools && window.rendererManager) {
            const gridPos = window.rendererManager.debugInfo.gridPosition;
            if (gridPos) {
                window.blockTools.performFill(gridPos);
            }
        }
        this.toggleFillMode();
    }

    setupSectionToggles() {
        document.querySelectorAll('.section-header').forEach(header => {
            const toggle = header.querySelector('.section-toggle');
            if (toggle) {
                toggle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggleSection(header);
                });
            }
        });
    }

    toggleSection(header) {
        const content = header.nextElementSibling;
        const toggle = header.querySelector('.section-toggle');
        
        content.classList.toggle('expanded');
        toggle.classList.toggle('expanded');
        
        this.saveUIState();
    }

    setupMenuToggle() {
        document.getElementById('toggle-menu').addEventListener('click', () => {
            const toolbar = document.getElementById('toolbar');
            const toggleButton = document.getElementById('toggle-menu');
            const arrow = toggleButton.querySelector('.menu-arrow');

            this.toolbarVisible = !this.toolbarVisible;
            
            if (this.toolbarVisible) {
                toolbar.classList.remove('hidden');
                toggleButton.classList.remove('menu-hidden');
            } else {
                toolbar.classList.add('hidden');
                toggleButton.classList.add('menu-hidden');
            }
            
            arrow.classList.toggle('collapsed');
            this.saveUIState();
        });
    }

    setupKeyboardShortcuts() {
        window.addEventListener('keydown', (event) => {
            // Debug console toggle
            if (event.key === '`') {
                const debugConsole = document.getElementById('debug-console');
                debugConsole.classList.toggle('visible');
                event.preventDefault();
            }

            // Delete key for selected items
            if ((event.key === 'Delete' || event.key === 'Backspace') && window.blockTools) {
                if (window.blockTools.selectedPlacedAsset) {
                    window.blockTools.deleteSelectedAsset();
                } else if (window.blockTools.selectedBlock) {
                    window.blockTools.deleteSelectedBlock();
                }
                event.preventDefault();
            }

            // Undo/Redo shortcuts
            if (event.ctrlKey || event.metaKey) {
                if (event.key === 'z') {
                    if (event.shiftKey) {
                        if (window.actionHistory) {
                            window.actionHistory.redo();
                        }
                    } else {
                        if (window.actionHistory) {
                            window.actionHistory.undo();
                        }
                    }
                    event.preventDefault();
                }
            }

            // Tool shortcuts
            if (!event.ctrlKey && !event.metaKey && !event.altKey) {
                switch (event.key) {
                    case '1':
                        this.selectTool('hand-tool');
                        break;
                    case '2':
                        this.selectTool('place-block');
                        break;
                    case '3':
                        this.selectTool('select-tool');
                        break;
                    case '4':
                        this.selectTool('remove-block');
                        break;
                    case '5':
                        this.selectTool('color-dropper');
                        break;
                }
            }
        });
    }

    selectTool(toolId) {
        const button = document.getElementById(toolId);
        if (button) {
            button.click();
        }
    }

    setupTextureGeneration() {
        const modal = document.getElementById('texture-generation-modal');
        const closeBtn = document.querySelector('.close-modal');
        const generateBtn = document.getElementById('generate-texture-btn');
        const cancelBtn = document.getElementById('cancel-generate');

        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        cancelBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        generateBtn.addEventListener('click', () => {
            this.generateTexture();
        });

        // Close modal when clicking outside
        window.addEventListener('click', (event) => {
            if (event.target === modal) {
                modal.style.display = 'none';
            }
        });
    }

    async generateTexture() {
        const prompt = document.getElementById('texture-prompt').value.trim();
        if (!prompt) {
            alert('Please enter a description for the texture.');
            return;
        }

        const generateBtn = document.getElementById('generate-texture-btn');
        generateBtn.disabled = true;
        generateBtn.textContent = 'Generating...';

        try {
            // Expand the prompt with AI
            const expandedPrompt = await this.expandTexturePrompt(prompt);
            
            // Generate the texture
            const result = await websim.imageGen({
                prompt: expandedPrompt,
                aspect_ratio: "1:1"
            });

            // Add to texture library
            if (window.assets) {
                window.assets.addTextureToLibrary(result.url, `Generated: ${prompt}`);
            }

            document.getElementById('texture-generation-modal').style.display = 'none';
            document.getElementById('texture-prompt').value = '';

        } catch (error) {
            console.error('Error generating texture:', error);
            alert('Failed to generate texture. Please try again.');
        } finally {
            generateBtn.disabled = false;
            generateBtn.textContent = 'Generate';
        }
    }

    async expandTexturePrompt(prompt) {
        try {
            const completion = await websim.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: "You are a texture generation expert. Expand the user's brief description into a detailed, specific prompt for generating a high-quality texture. Focus on material properties, surface details, lighting, and visual characteristics. Keep it under 200 words."
                    },
                    {
                        role: "user",
                        content: `Create a detailed texture generation prompt for: ${prompt}`
                    }
                ]
            });
            
            return completion.content;
        } catch (error) {
            console.error('Error expanding prompt:', error);
            return prompt; // Fallback to original prompt
        }
    }

    saveUIState() {
        const state = {
            toolbarVisible: this.toolbarVisible,
            currentTool: this.currentTool,
            sections: {}
        };

        // Save section states
        document.querySelectorAll('.section-header').forEach(header => {
            const content = header.nextElementSibling;
            const sectionName = header.querySelector('h3').textContent;
            state.sections[sectionName] = content.classList.contains('expanded');
        });

        localStorage.setItem('levelEditor_uiState', JSON.stringify(state));
    }

    loadUIState() {
        try {
            const savedState = localStorage.getItem('levelEditor_uiState');
            if (savedState) {
                const state = JSON.parse(savedState);
                
                // Restore toolbar visibility
                if (!state.toolbarVisible) {
                    const toolbar = document.getElementById('toolbar');
                    const toggleButton = document.getElementById('toggle-menu');
                    const arrow = toggleButton.querySelector('.menu-arrow');
                    
                    toolbar.classList.add('hidden');
                    toggleButton.classList.add('menu-hidden');
                    arrow.classList.add('collapsed');
                    this.toolbarVisible = false;
                }

                // Restore section states
                document.querySelectorAll('.section-header').forEach(header => {
                    const content = header.nextElementSibling;
                    const sectionName = header.querySelector('h3').textContent;
                    const toggle = header.querySelector('.section-toggle');
                    
                    if (state.sections && state.sections[sectionName] !== undefined) {
                        if (state.sections[sectionName]) {
                            content.classList.add('expanded');
                        } else {
                            content.classList.remove('expanded');
                            toggle.classList.add('expanded');
                        }
                    }
                });

                // Restore current tool
                if (state.currentTool) {
                    this.selectTool(state.currentTool);
                }
            }
        } catch (error) {
            console.error('Error loading UI state:', error);
        }
    }
}

// Initialize UI controls
window.uiControls = new UIControls();

