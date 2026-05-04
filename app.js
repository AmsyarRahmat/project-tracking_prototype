document.addEventListener('DOMContentLoaded', () => {
    // --- DOM ELEMENT SELECTORS ---
    const navisInput = document.getElementById('navis-input');
    const ghostText = document.getElementById('ghost-text');
    const commandSuggestions = document.getElementById('command-suggestions');
    const viewContainer = document.getElementById('view-container');
    const lobbyList = document.getElementById('project-list');
    const workspaceTitle = document.getElementById('workspace-title');
    const taskList = document.getElementById('task-list');
    const omniLogContent = document.getElementById('log-content');
    const goPortal = document.getElementById('go-portal');
    const goLink = document.getElementById('go-link');
    const sequentialCounter = document.getElementById('sequential-counter');
    const progressHeaderLine = document.getElementById('progress-header-line');
    const manualAddTaskBtn = document.getElementById('add-task-manual-btn');
    const manualAddProjectBtn = document.getElementById('add-project-manual-btn');
    const backButton = document.getElementById('back-button');
    const lobbyButton = document.getElementById('lobby-button');

    // --- STATE MANAGEMENT ---
    let state = {
        projects: {},
        currentView: 'lobby',
        activeProjectId: null,
        activeChart: 'status', // 'status', 'priority', 'completion'
        sequentialLoop: null,
        log: [],
        lastEscPress: 0,
        history: [], // For back navigation
    };

    const COMMANDS = ['/go', '/add', '/create', '/log', '/status', '/rm', '/delete', '/back'];

    // --- INITIALIZATION ---
    function initialize() {
        loadState();
        navisInput.focus();
        switchView('lobby', true, false);
        renderLobby();
        setupCommandSuggestions();

        // --- EVENT LISTENERS ---
        navisInput.addEventListener('keydown', (e) => {
            if (e.key === 'Tab' && ghostText.textContent) {
                e.preventDefault();
                navisInput.value = ghostText.textContent;
                handleGhostText(); // Update ghost text after accepting
            }
        });
        navisInput.addEventListener('keydown', handleNavisInput);
        navisInput.addEventListener('input', handleGhostText);
        document.addEventListener('keydown', handleGlobalKeys);
        manualAddTaskBtn.addEventListener('click', handleManualAddTask);
        manualAddProjectBtn.addEventListener('click', handleManualAddProject);
        backButton.addEventListener('click', goBack);
        lobbyButton.addEventListener('click', () => switchView('lobby'));
        
        document.querySelector('.chart-toggle').addEventListener('click', (e) => {
            if (e.target.matches('.chart-toggle-btn')) {
                const chartType = e.target.dataset.chart;
                state.activeChart = chartType;
                updateChartVisibility();
                // No need to re-render all charts, just show the correct one
                document.querySelectorAll('.chart-toggle-btn').forEach(btn => btn.classList.remove('active'));
                e.target.classList.add('active');
            }
        });
    }

    // --- NLP PARSER & COMMAND HANDLING ---

    /**
     * Step 1: The NLP Parser Logic
     * Parses the user's input string into a structured command object.
     * @param {string} input - The raw string from the Navis Bar.
     * @returns {{action: string|null, target: string|null, quantity: number|null, secondaryTarget: string|null}}
     */
    function nlpParseCommand(input) {
        const originalInput = input;
        input = input.trim();
        let action = null, target = null, quantity = null, secondaryTarget = null;

        // Pattern definitions - More robust
        const patterns = [
            // Add task to a specific project: /add "new task" to "project name"
            { regex: /^(?:\/add|new)\s+(?:"([^"]+)"|'([^']+)')\s+to\s+(?:"([^"]+)"|'([^']+)')/i, action: 'add_to_project', targetIndex: 1, secondaryTargetIndex: 3 },
            // Status: /status "in-progress" "item name"
            { regex: /^\/status\s+(?:"([^"]+)"|'([^']+)|\S+)\s+(?:"([^"]+)"|'([^']+)|\S+)/i, action: 'status', targetIndex: 1, secondaryTargetIndex: 3 },
            // Creation/Deletion with quotes: /add "New Project", /rm "Old Task"
            { regex: /^(?:\/add|new|\/rm|\/delete)\s+(?:"([^"]+)"|'([^']+)')/i, action: 'auto', targetIndex: 1 },
            // Creation/Deletion without quotes: /add MyProject, /rm MyTask
            { regex: /^(?:\/add|new|\/rm|\/delete)\s+(\S+)/i, action: 'auto', targetIndex: 1 },
            // Batching: create 5 tasks
            { regex: /^(?:create|add)\s+(\d+)/i, action: 'create', quantityIndex: 1 },
            // Navigation: /go lobby
            { regex: /^\/go\s+(\S+)/i, action: 'navigate', targetIndex: 1 },
            // Simple commands
            { regex: /^\/back$/i, action: 'back' },
            { regex: /^\/log$/i, action: 'log' }
        ];

        for (const p of patterns) {
            const match = input.match(p.regex);
            if (match) {
                // Determine action for 'auto' type
                if (p.action === 'auto') {
                    action = /^\/(rm|delete)/.test(match[0]) ? 'delete' : 'add';
                } else {
                    action = p.action;
                }

                // Consolidate matched groups for quoted or unquoted strings
                if (p.targetIndex) target = match[p.targetIndex] || match[p.targetIndex + 1];
                if (p.quantityIndex) quantity = parseInt(match[p.quantityIndex], 10);
                if (p.secondaryTargetIndex) secondaryTarget = match[p.secondaryTargetIndex] || match[p.secondaryTargetIndex + 1];
                
                break;
            }
        }
        
        // If no pattern matched, assume it's a navigation attempt by project name
        if (!action && originalInput.trim() && !originalInput.startsWith('/')) {
            const projectExists = Object.values(state.projects).find(p => p.name.toLowerCase() === originalInput.trim().toLowerCase());
            if (projectExists) {
                action = 'navigate';
                target = projectExists.name;
            }
        }

        return { action, target, quantity, secondaryTarget };
    }

    /**
     * Step 2: The Command Controller (The "Middleman")
     * Takes the parsed command and executes the corresponding logic.
     * @param {object} command - The command object from nlpParseCommand.
     */
    function handleCommand(command) {
        logCommand(navisInput.value);
        const { action, target, quantity, secondaryTarget } = command;

        if (!action) {
            showToast(`Unknown command.`);
            navisInput.parentElement.classList.add('shake');
            setTimeout(() => navisInput.parentElement.classList.remove('shake'), 500);
            return;
        }

        switch (action) {
            case 'navigate':
                const project = Object.values(state.projects).find(p => p.name.toLowerCase() === target.toLowerCase());
                if (project) {
                    state.activeProjectId = project.id;
                    renderWorkspace();
                    switchView('workspace');
                    showToast(`Switched to project: ${project.name}`);
                } else if (['lobby', 'workspace', 'omni-log'].includes(target)) {
                    switchView(target);
                } else {
                    showToast(`Error: Cannot find project or view '${target}'.`);
                }
                break;

            case 'add':
                if (!target) return showToast('Error: Name cannot be empty.');
                if (state.currentView === 'lobby') {
                    addProject(target);
                    showToast(`Project '${target}' created.`, 'workspace');
                } else if (state.currentView === 'workspace') {
                    addTask(target, 'normal');
                    showToast(`Task '${target}' added.`);
                }
                break;
            
            case 'add_to_project':
                if (!target || !secondaryTarget) return showToast('Error: Invalid format. Use /add "task" to "project".');
                const targetProject = Object.values(state.projects).find(p => p.name.toLowerCase() === secondaryTarget.toLowerCase());
                if (targetProject) {
                    addTask(target, 'normal', targetProject.id);
                    showToast(`Task '${target}' added to project '${targetProject.name}'.`);
                } else {
                    showToast(`Error: Project '${secondaryTarget}' not found.`);
                }
                break;

            case 'create':
                if (state.currentView === 'workspace' && quantity > 0) {
                    startSequentialLoop(quantity);
                } else {
                    showToast('Error: Use "create [number] tasks" inside a project.');
                }
                break;
            
            case 'delete':
                if (!target) return showToast('Error: Specify what to delete. Use /rm "item name".');
                deleteItem(target);
                break;

            case 'status':
                setStatus(target, secondaryTarget);
                break;

            case 'back':
                goBack();
                break;

            case 'log':
                switchView(state.currentView === 'omni-log' ? (state.history[state.history.length - 1] || 'lobby') : 'omni-log');
                break;
        }
    }

    function handleNavisInput(e) {
        if (e.key === 'Enter') {
            const commandText = navisInput.value.trim();
            if (!commandText) return;

            if (state.sequentialLoop) {
                processSequentialLoop(commandText);
            } else {
                const command = nlpParseCommand(commandText);
                handleCommand(command);
            }
            navisInput.value = '';
            ghostText.textContent = '';
        } else if (e.key === 'Tab') {
            e.preventDefault();
            if (ghostText.textContent) {
                navisInput.value = ghostText.textContent;
                handleGhostText(); // Update ghost text after accepting
            }
        }
    }

    /**
     * Step 3: The "Ghost Text" (NLP Suggestions)
     */
    function handleGhostText() {
        const input = navisInput.value.toLowerCase();
        if (!input.startsWith('/')) {
            ghostText.textContent = '';
            return;
        }
        const suggestion = COMMANDS.find(cmd => cmd.startsWith(input) && cmd !== input);
        if (suggestion) {
            ghostText.textContent = suggestion;
        } else {
            ghostText.textContent = '';
        }
    }

    function setupCommandSuggestions() {
        commandSuggestions.innerHTML = '';
        COMMANDS.forEach(cmd => {
            const span = document.createElement('span');
            span.textContent = cmd;
            span.onclick = () => {
                navisInput.value = cmd + ' ';
                navisInput.focus();
                handleGhostText();
            };
            commandSuggestions.appendChild(span);
        });
    }


    // --- EVENT HANDLERS (Original) ---
    function handleGlobalKeys(e) {
        if (e.key === 'Escape') {
            const now = Date.now();
            if (now - state.lastEscPress < 300) { // Double-tap
                if (state.sequentialLoop) {
                    resetLoop();
                    showToast('Sequential loop cancelled.');
                }
                switchView('lobby');
            }
            state.lastEscPress = now;
        }
    }

    function handleManualAddTask() {
        const taskName = prompt('Enter new task name:');
        if (taskName) {
            addTask(taskName, 'normal');
        }
    }

    function handleManualAddProject() {
        const projectName = prompt('Enter new project name:');
        if (projectName) {
            addProject(projectName);
        }
    }

    // --- VIEW & RENDER ---
    function switchView(targetView, immediate = false, newHistoryEntry = true) {
        if (newHistoryEntry && targetView !== state.currentView) {
            state.history.push(state.currentView);
        }
        
        if (targetView === 'lobby') {
            state.history = []; // Clear history when returning to lobby
        }

        backButton.classList.toggle('visible', state.history.length > 0);

        let viewIndex = 0;
        if (targetView === 'workspace' && state.activeProjectId) viewIndex = 1;
        if (targetView === 'omni-log') viewIndex = 2;

        viewContainer.style.transition = immediate ? 'none' : 'transform 0.5s cubic-bezier(0.19, 1, 0.22, 1)';
        viewContainer.style.transform = `translateX(-${viewIndex * 100}vw)`;
        state.currentView = ['lobby', 'workspace', 'omni-log'][viewIndex];
        
        if (state.currentView === 'workspace') {
            renderAllCharts();
        }

        updateProgress();
        navisInput.focus();
    }

    function goBack() {
        const lastView = state.history.pop();
        if (lastView) {
            switchView(lastView, false, false);
        }
        backButton.classList.toggle('visible', state.history.length > 0);
    }

    function renderLobby() {
        lobbyList.innerHTML = '';
        Object.values(state.projects).forEach(proj => {
            const card = createCard(proj.id, proj.name, 'project', 'normal', false, proj.status);
            card.addEventListener('click', () => {
                state.activeProjectId = proj.id;
                renderWorkspace();
                switchView('workspace');
            });
            lobbyList.appendChild(card);
        });
    }

    function renderWorkspace() {
        const project = state.projects[state.activeProjectId];
        if (!project) return;
        workspaceTitle.textContent = project.name;
        taskList.innerHTML = '';
        project.tasks.forEach(task => {
            const card = createCard(task.id, task.name, 'task', task.priority, task.done, task.status);
            card.addEventListener('click', () => toggleTaskDone(task.id));
            taskList.appendChild(card);
        });
        updateProgress();
        renderAllCharts();
        updateChartVisibility(); // Ensure correct chart is visible on render
    }

    // --- CHARTING ---
    let charts = {
        status: null,
        priority: null,
        completion: null
    };

    function renderAllCharts() {
        if (state.currentView !== 'workspace' || !state.activeProjectId) return;
        const project = state.projects[state.activeProjectId];
        if (!project) return;

        renderStatusChart(project);
        renderPriorityChart(project);
        renderCompletionChart(project);
    }

    function updateChartVisibility() {
        document.getElementById('task-status-chart').style.display = 'none';
        document.getElementById('task-priority-chart').style.display = 'none';
        document.getElementById('task-completion-chart').style.display = 'none';
        
        if (state.activeChart) {
            const chartToShow = document.getElementById(`task-${state.activeChart}-chart`);
            if(chartToShow) chartToShow.style.display = 'block';
        }
        
        document.querySelectorAll('.chart-toggle-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.chart === state.activeChart);
        });
    }

    function renderStatusChart(project) {
        const ctx = document.getElementById('task-status-chart').getContext('2d');
        const statusCounts = { 'not-started': 0, 'in-progress': 0, 'completed': 0 };
        project.tasks.forEach(task => { statusCounts[task.status]++; });

        const data = {
            labels: ['Not Started', 'In Progress', 'Completed'],
            datasets: [{
                data: [statusCounts['not-started'], statusCounts['in-progress'], statusCounts['completed']],
                backgroundColor: ['#E2E8F0', '#63B3ED', '#68D391'],
                hoverBackgroundColor: ['#CBD5E0', '#4299E1', '#48BB78'],
                borderColor: 'transparent',
                borderWidth: 0
            }]
        };

        if (charts.status) {
            charts.status.data = data;
            charts.status.update();
        } else {
            charts.status = new Chart(ctx, {
                type: 'doughnut',
                data: data,
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: true, position: 'bottom', labels: { color: 'var(--text-secondary)' } } }
                }
            });
        }
    }

    function renderPriorityChart(project) {
        const ctx = document.getElementById('task-priority-chart').getContext('2d');
        const priorityCounts = { 'low': 0, 'normal': 0, 'high': 0, 'urgent': 0 };
        project.tasks.forEach(task => { priorityCounts[task.priority]++; });

        const data = {
            labels: ['Low', 'Normal', 'High', 'Urgent'],
            datasets: [{
                label: 'Tasks by Priority',
                data: [priorityCounts['low'], priorityCounts['normal'], priorityCounts['high'], priorityCounts['urgent']],
                backgroundColor: ['#C6F6D5', '#BEE3F8', '#F6E05E', '#F56565']
            }]
        };

        if (charts.priority) {
            charts.priority.data = data;
            charts.priority.update();
        } else {
            charts.priority = new Chart(ctx, {
                type: 'bar',
                data: data,
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { 
                        y: { beginAtZero: true, ticks: { stepSize: 1, color: 'var(--text-secondary)' }, grid: { color: 'var(--border-color)' } },
                        x: { ticks: { color: 'var(--text-secondary)' }, grid: { display: false } }
                    }
                }
            });
        }
    }

    function renderCompletionChart(project) {
        const ctx = document.getElementById('task-completion-chart').getContext('2d');
        const completedTasks = project.tasks
            .filter(t => t.status === 'completed' && t.completedAt)
            .sort((a, b) => a.completedAt - b.completedAt);

        const cumulativeData = {};
        let count = 0;
        completedTasks.forEach(task => {
            const date = new Date(task.completedAt).toLocaleDateString();
            count++;
            cumulativeData[date] = count;
        });

        const labels = Object.keys(cumulativeData);
        const dataPoints = Object.values(cumulativeData);

        const data = {
            labels: labels,
            datasets: [{
                label: 'Tasks Completed',
                data: dataPoints,
                fill: true,
                borderColor: '#4A90E2',
                backgroundColor: 'rgba(74, 144, 226, 0.1)',
                tension: 0.1
            }]
        };

        if (charts.completion) {
            charts.completion.data = data;
            charts.completion.update();
        } else {
            charts.completion = new Chart(ctx, {
                type: 'line',
                data: data,
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { 
                        y: { beginAtZero: true, ticks: { stepSize: 1, color: 'var(--text-secondary)' }, grid: { color: 'var(--border-color)' } },
                        x: { ticks: { color: 'var(--text-secondary)' }, grid: { color: 'var(--border-color)' } }
                    }
                }
            });
        }
    }


    function createCard(id, name, type, priority = 'normal', done = false, status = 'not-started') {
        const card = document.createElement('div');
        card.className = `card card-${type}`;
        card.dataset.id = id;
        if (done) card.classList.add('done');
        if (type === 'task') card.classList.add(`priority-${priority}`);

        const title = document.createElement('span');
        title.className = 'card-title';
        title.textContent = name;
        card.appendChild(title);

        const footer = document.createElement('div');
        footer.className = 'card-footer';

        const statusBadge = document.createElement('span');
        statusBadge.className = `status-badge status-${status.replace(/\s+/g, '-').toLowerCase()}`;
        statusBadge.textContent = status;
        footer.appendChild(statusBadge);

        card.appendChild(footer);

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.innerHTML = '&#x2715;'; // X icon
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteItem(id, type);
        });
        card.appendChild(deleteBtn);

        // Add snap-in animation class after a short delay to ensure it runs
        setTimeout(() => card.classList.add('snap-in'), 10);

        return card;
    }

    // --- CORE LOGIC ---
    function addProject(name) {
        const id = 'proj_' + Date.now();
        state.projects[id] = { id, name, tasks: [], status: 'not-started', createdAt: Date.now() };
        renderLobby();
        saveState();
        // Automatically switch to the new project
        state.activeProjectId = id;
        renderWorkspace();
        switchView('workspace');
        showToast(`Project '${name}' created.`, 'workspace');
    }

    function addTask(name, priority, projectId = state.activeProjectId) {
        if (!projectId) return;
        const id = 'task_' + Date.now();
        const task = { id, name, priority, done: false, status: 'not-started', createdAt: Date.now(), completedAt: null };
        state.projects[projectId].tasks.push(task);
        
        // Only re-render if the change affects the current view
        if (projectId === state.activeProjectId) {
            renderWorkspace();
        }
        saveState();
    }

    function setStatus(newStatus, targetId) {
        if (!newStatus) return showToast('Error: Status cannot be empty. Use "not-started", "in-progress", or "completed".');
        const validStatuses = ['not-started', 'in-progress', 'completed'];
        if (!validStatuses.includes(newStatus)) return showToast('Error: Invalid status.');

        let itemUpdated = false;
        let targetItem = null;

        // Search for the target in all projects and tasks
        for (const projId in state.projects) {
            const project = state.projects[projId];
            if (project.name.toLowerCase() === targetId.toLowerCase()) {
                targetItem = project;
                break;
            }
            const task = project.tasks.find(t => t.name.toLowerCase() === targetId.toLowerCase());
            if (task) {
                targetItem = task;
                break;
            }
        }

        if (targetItem) {
            targetItem.status = newStatus;
            if (newStatus === 'completed' && !targetItem.completedAt) {
                targetItem.completedAt = Date.now();
                targetItem.done = true;
            } else if (newStatus !== 'completed') {
                targetItem.completedAt = null;
                targetItem.done = false;
            }
            itemUpdated = true;
        }

        if (itemUpdated) {
            showToast(`Status updated to ${newStatus}`);
            renderLobby();
            if (state.currentView === 'workspace') {
                renderWorkspace();
            }
            saveState();
        } else {
            showToast('Error: Item ID not found.');
        }
    }

    function toggleTaskDone(taskId) {
        const project = state.projects[state.activeProjectId];
        if (!project) return;
        const task = project.tasks.find(t => t.id === taskId);
        if (task) {
            task.done = !task.done;
            task.status = task.done ? 'completed' : 'in-progress'; // Auto-update status
            if (task.done && !task.completedAt) {
                task.completedAt = Date.now();
            } else if (!task.done) {
                task.completedAt = null;
            }
            renderWorkspace();
            saveState();
        }
    }
    
    function deleteItem(targetName) {
        let itemDeleted = false;
        const targetLower = targetName.toLowerCase();

        // Try to delete a project first
        const projectToDelete = Object.values(state.projects).find(p => p.name.toLowerCase() === targetLower);
        if (projectToDelete) {
            // If we are inside the project we are deleting, go back to the lobby
            if (state.activeProjectId === projectToDelete.id) {
                switchView('lobby');
            }
            delete state.projects[projectToDelete.id];
            showToast(`Project '${projectToDelete.name}' deleted.`);
            renderLobby();
            itemDeleted = true;
        } else {
            // If not a project, try to delete a task within the current project
            if (state.currentView === 'workspace' && state.activeProjectId) {
                const project = state.projects[state.activeProjectId];
                const initialTaskCount = project.tasks.length;
                project.tasks = project.tasks.filter(task => task.name.toLowerCase() !== targetLower);
                if (project.tasks.length < initialTaskCount) {
                    showToast(`Task '${targetName}' deleted.`);
                    renderWorkspace();
                    itemDeleted = true;
                }
            }
        }

        if (!itemDeleted) {
            showToast(`Error: Could not find '${targetName}' to delete.`);
        }
        saveState();
    }

    // --- SEQUENTIAL LOOP ---
    function startSequentialLoop(total) {
        state.sequentialLoop = { total, current: 1 };
        sequentialCounter.textContent = `Step 1 of ${total}`;
        sequentialCounter.style.opacity = '1';
        navisInput.placeholder = `Enter task 1...`;
        navisInput.focus();
    }

    function processSequentialLoop(taskName) {
        addTask(taskName, 'normal');
        const loop = state.sequentialLoop;
        if (loop.current >= loop.total) {
            resetLoop();
            showToast(`${loop.total} tasks created successfully.`);
        } else {
            loop.current++;
            sequentialCounter.textContent = `Step ${loop.current} of ${loop.total}`;
            navisInput.placeholder = `Enter task ${loop.current}...`;
        }
    }

    function resetLoop() {
        state.sequentialLoop = null;
        sequentialCounter.style.opacity = '0';
        navisInput.placeholder = '>';
    }

    // --- UI FEEDBACK ---
    function showToast(message, targetView, callback) {
        goPortal.querySelector('span').textContent = message;
        if (targetView) {
            goLink.style.display = 'inline';
            goLink.onclick = (e) => {
                e.preventDefault();
                if (callback) callback();
                switchView(targetView);
                goPortal.classList.remove('show');
            };
        } else {
            goLink.style.display = 'none';
        }
        goPortal.classList.add('show');
        setTimeout(() => goPortal.classList.remove('show'), 4000);
    }

    function updateProgress() {
        if (state.currentView !== 'workspace' || !state.activeProjectId) {
            progressHeaderLine.style.width = '0%';
            return;
        }
        const project = state.projects[state.activeProjectId];
        if (!project || !project.tasks || project.tasks.length === 0) {
            progressHeaderLine.style.width = '0%';
            return;
        }
        const completed = project.tasks.filter(t => t.status === 'completed').length;
        const percentage = (completed / project.tasks.length) * 100;
        progressHeaderLine.style.width = `${percentage}%`;
    }

    // --- DATA PERSISTENCE ---
    function saveState() {
        localStorage.setItem('navisState', JSON.stringify(state));
    }

    function loadState() {
        const savedState = localStorage.getItem('navisState');
        if (savedState) {
            try {
                const loadedState = JSON.parse(savedState);
                // A simple merge to preserve the original state object reference
                Object.assign(state, loadedState);

                // Re-initialize non-serializable or transient parts
                charts = { status: null, priority: null, completion: null };
                state.sequentialLoop = null;
                state.lastEscPress = 0;
                
                if (!state.activeChart) state.activeChart = 'status';
                if (!state.projects) state.projects = {};
                if (!state.log) state.log = [];
                if (!state.history) state.history = [];

            } catch (e) {
                console.error("Failed to parse state from localStorage", e);
                // If parsing fails, start with a clean state
                state.projects = {};
                state.log = [];
                state.history = [];
            }
        }
    }

    function logCommand(command) {
        if (!state.log) state.log = [];
        const logMessage = `[${new Date().toLocaleTimeString()}] ${command}`;
        state.log.push(logMessage);
        
        // Re-render the entire log to stay in sync with the state
        omniLogContent.innerHTML = '';
        state.log.forEach(msg => {
            const logEntry = document.createElement('p');
            logEntry.textContent = msg;
            omniLogContent.appendChild(logEntry);
        });
        saveState(); // Save state after logging
    }

    // --- KICK IT OFF ---
    initialize(); // <-- THIS LINE WAS MISSING. IT WILL START THE APP.
});
