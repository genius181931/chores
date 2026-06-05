// =========================================================
// KONFIGURASI API GOOGLE APPS SCRIPT
// =========================================================
const API_URL = "https://script.google.com/macros/s/AKfycbw-BkdtIKkhiA8XAgTnYCena0pCouvomsQNQzcFckYqYhQpeQS-xMwfuLmx2dvPsxdN/exec";

// =========================================================
// STATE & VARIABEL GLOBAL
// =========================================================
let state = {
    pin: "2323",
    children: [], // Array of {id, name, stars}
    activeChildId: null,
    chores: []
};

let timers = {};

// DOM Elements
const elTotalStars = document.getElementById('total-stars');
const elProfilesContainer = document.getElementById('profiles-container');
const elTodoList = document.getElementById('todo-list');
const elPendingList = document.getElementById('pending-list');
const elCrosscheckList = document.getElementById('crosscheck-list');
const toastEl = document.getElementById('toast');
const elTaskAssignee = document.getElementById('task-assignee');
const elManageProfilesList = document.getElementById('manage-profiles-list');

// =========================================================
// INISIALISASI
// =========================================================
async function init() {
    if (!API_URL) {
        showToast("⚠️ API URL not set! Check script.js", 5000);
        elTodoList.innerHTML = "<p>Please enter API URL.</p>";
        // Mock data for display testing if no API
        state.children = [{ id: 'child_1', name: 'Kiddo', stars: 15 }];
        state.activeChildId = 'child_1';
        renderUI();
        return;
    }
    await fetchData();
    
    // Auto-refresh every 3 seconds
    setInterval(fetchData, 3000);
}

async function fetchData() {
    try {
        // Optimistic Load from Cache
        const cachedData = localStorage.getItem('choresData');
        if (cachedData) {
            const data = JSON.parse(cachedData);
            updateState(data);
            renderUI();
        } else {
            elTodoList.innerHTML = '<p class="loading">Loading your tasks...</p>';
        }

        const response = await fetch(`${API_URL}?action=getData`);
        const data = await response.json();

        // Save to cache
        localStorage.setItem('choresData', JSON.stringify(data));

        updateState(data);
        renderUI();
    } catch (error) {
        console.error(error);
        if (!localStorage.getItem('choresData')) {
            showToast("Failed to fetch data from server.");
        }
    }
}

function updateState(data) {
    state.pin = data.pin || "2323";
    state.children = data.children || [];
    state.chores = data.chores || [];

    // Set active child if not set
    if (!state.activeChildId && state.children.length > 0) {
        state.activeChildId = state.children[0].id;
    }
}

// =========================================================
// RENDER UI
// =========================================================
function renderUI() {
    // Render Profiles & Assignee dropdown
    elProfilesContainer.innerHTML = '';
    elTaskAssignee.innerHTML = '<option value="ALL">All Kids</option>';
    elManageProfilesList.innerHTML = '';

    state.children.forEach(c => {
        // Child Card
        let card = document.createElement('div');
        card.className = 'profile-card' + (c.id === state.activeChildId ? ' active' : '');
        const icon = c.icon || '🧒';
        card.innerHTML = `
            <div class="profile-avatar">${icon}</div>
            <div class="profile-name">${c.name}</div>
        `;
        card.onclick = () => selectChild(c.id);
        elProfilesContainer.appendChild(card);

        // Assignee Option
        let opt2 = document.createElement('option');
        opt2.value = c.id;
        opt2.innerText = c.name;
        elTaskAssignee.appendChild(opt2);

        // Manage Profile Item
        let manageItem = document.createElement('div');
        manageItem.className = 'profile-list-item slide-up';
        manageItem.innerHTML = `
            <div class="profile-list-item-info">
                <span>${icon}</span>
                <span>${c.name}</span>
            </div>
            <button class="btn-edit jelly-btn" onclick="openEditModal('${c.id}', '${c.name}', '${icon}')">Edit</button>
        `;
        elManageProfilesList.appendChild(manageItem);
    });

    // Update Stars Display for Active Child
    const activeChild = state.children.find(c => c.id === state.activeChildId);
    if (activeChild) {
        elTotalStars.innerText = activeChild.stars;
    }

    // Render Lists
    elTodoList.innerHTML = '';
    elPendingList.innerHTML = '';
    elCrosscheckList.innerHTML = '';

    let hasTodo = false;
    let hasPending = false;
    let hasCrosscheck = false;

    state.chores.forEach(chore => {
        // Apakah tugas ini milik anak yang sedang aktif?
        const isForActive = chore.AssigneeID === 'ALL' || chore.AssigneeID === state.activeChildId;

        // Render untuk Mode Anak (hanya tampilkan tugasnya sendiri)
        if (isForActive) {
            if (chore.Status === 'Todo') {
                elTodoList.appendChild(createChoreCard(chore, 'todo'));
                hasTodo = true;
            } else if (chore.Status === 'Pending') {
                elPendingList.appendChild(createChoreCard(chore, 'pending'));
                hasPending = true;
            }
        }

        // Render untuk Mode Orang Tua (tampilkan semua Pending)
        if (chore.Status === 'Pending') {
            elCrosscheckList.appendChild(createCrosscheckCard(chore));
            hasCrosscheck = true;
        }
    });

    if (!hasTodo) elTodoList.innerHTML = '<p>Yay! No tasks right now. 🎉</p>';
    if (!hasPending) elPendingList.innerHTML = '<p>No tasks pending approval.</p>';
    if (!hasCrosscheck) elCrosscheckList.innerHTML = '<p>All tasks are checked.</p>';
}

function selectChild(id) {
    if (state.activeChildId === id) return;
    state.activeChildId = id;
    renderUI();
}

// =========================================================
// CARDS & TIMER
// =========================================================
function createChoreCard(chore, type) {
    const card = document.createElement('div');
    card.className = 'chore-card slide-up';

    let timeInfo = '';
    if (chore.TimeLimitMin > 0) {
        timeInfo = `<div class="chore-reward">⏱️ Max ${chore.TimeLimitMin}m (⭐ ${chore.FastReward} / ${chore.SlowReward})</div>`;
    } else {
        timeInfo = `<div class="chore-reward">⭐ ${chore.FastReward}</div>`;
    }

    card.innerHTML = `
        <div class="chore-header">
            <div>
                <div class="chore-title">${chore.TaskName}</div>
                <div class="chore-desc">${chore.Description}</div>
            </div>
            ${timeInfo}
        </div>
    `;

    if (type === 'todo') {
        if (chore.TimeLimitMin > 0) {
            const timerContainer = document.createElement('div');
            timerContainer.innerHTML = `
                <div class="timer-display" id="timer-${chore.ID}">00:00</div>
                <button class="action-btn jelly-btn start-btn" id="start-${chore.ID}" onclick="startTimer('${chore.ID}')">▶️ Start Task</button>
                <button class="action-btn jelly-btn finish hidden" id="finish-${chore.ID}" onclick="finishTask('${chore.ID}', true)">✅ Finish</button>
            `;
            card.appendChild(timerContainer);
            
            const savedStartTime = localStorage.getItem('timer_' + chore.ID);
            if (savedStartTime) {
                setTimeout(() => resumeTimer(chore.ID, parseInt(savedStartTime)), 0);
            }
        } else {
            const btn = document.createElement('button');
            btn.className = 'action-btn finish jelly-btn';
            btn.innerText = '✅ Mark as Done';
            btn.onclick = () => finishTask(chore.ID, false);
            card.appendChild(btn);
        }
    } else if (type === 'pending') {
        const status = document.createElement('div');
        status.innerHTML = `<em>Waiting for Parent's approval ⏳</em>`;
        status.style.color = 'var(--primary)';
        status.style.fontWeight = 'bold';
        card.appendChild(status);
    }
    return card;
}

function createCrosscheckCard(chore) {
    const card = document.createElement('div');
    card.className = 'chore-card slide-up';

    let earnedStars = chore.FastReward;
    let childName = "All Kids";
    if (chore.AssigneeID !== "ALL") {
        const c = state.children.find(x => x.id === chore.AssigneeID);
        if (c) childName = c.name;
    }

    card.innerHTML = `
        <button class="btn-delete" onclick="deleteTask('${chore.ID}')">Delete</button>
        <div class="chore-header">
            <div>
                <div class="chore-title">${chore.TaskName} <span style="font-size:0.8rem; background:#eee; padding:2px 6px; border-radius:5px;">${childName}</span></div>
                <div class="chore-desc">${chore.Description}</div>
            </div>
        </div>
        <p style="margin-top:10px;">Give Stars: 
            <input type="number" id="reward-for-${chore.ID}" value="${earnedStars}" style="width:60px; padding:5px;">
        </p>
        <div class="crosscheck-actions">
            <button class="btn-approve jelly-btn" onclick="approveTask('${chore.ID}', '${chore.AssigneeID}')">✅ Approve</button>
            <button class="btn-reject jelly-btn" onclick="rejectTask('${chore.ID}')">❌ Redo</button>
        </div>
    `;
    return card;
}

function startTimer(id) {
    const btnStart = document.getElementById(`start-${id}`);
    const btnFinish = document.getElementById(`finish-${id}`);
    const display = document.getElementById(`timer-${id}`);

    btnStart.classList.add('hidden');
    btnFinish.classList.remove('hidden');

    const startTime = Date.now();
    localStorage.setItem('timer_' + id, startTime);

    timers[id] = setInterval(() => {
        let seconds = Math.floor((Date.now() - startTime) / 1000);
        let m = Math.floor(seconds / 60).toString().padStart(2, '0');
        let s = (seconds % 60).toString().padStart(2, '0');
        display.innerText = `${m}:${s}`;
    }, 1000);
}

function resumeTimer(id, startTime) {
    const btnStart = document.getElementById(`start-${id}`);
    const btnFinish = document.getElementById(`finish-${id}`);
    const display = document.getElementById(`timer-${id}`);

    if (btnStart) btnStart.classList.add('hidden');
    if (btnFinish) btnFinish.classList.remove('hidden');

    let seconds = Math.floor((Date.now() - startTime) / 1000);
    let m = Math.floor(seconds / 60).toString().padStart(2, '0');
    let s = (seconds % 60).toString().padStart(2, '0');
    if (display) display.innerText = `${m}:${s}`;

    timers[id] = setInterval(() => {
        let seconds = Math.floor((Date.now() - startTime) / 1000);
        let m = Math.floor(seconds / 60).toString().padStart(2, '0');
        let s = (seconds % 60).toString().padStart(2, '0');
        if (display) display.innerText = `${m}:${s}`;
    }, 1000);
}

// =========================================================
// API ACTIONS
// =========================================================
async function sendAction(dataObj) {
    if (!API_URL) { showToast("Use API_URL from Apps Script"); return false; }
    showToast("Processing...");
    try {
        const response = await fetch(API_URL, { method: 'POST', body: JSON.stringify(dataObj) });
        const res = await response.json();
        if (res.success) {
            await fetchData();
            return true;
        } else {
            showToast("Error: " + res.message);
            return false;
        }
    } catch (e) {
        showToast("Failed to connect to server.");
        return false;
    }
}

async function finishTask(id, isTimerBased) {
    if (isTimerBased) {
        if (timers[id]) {
            clearInterval(timers[id]);
            delete timers[id];
        }
        localStorage.removeItem('timer_' + id);
    }
    showToast("Task submitted! ⏳");
    await sendAction({ action: 'markPending', id: id });
}

async function approveTask(id, assigneeId) {
    const stars = document.getElementById(`reward-${id}`) ? document.getElementById(`reward-${id}`).value : document.getElementById(`reward-for-${id}`).value;

    // Jika tugas untuk ALL, kita anggap yang menyelesaikan adalah anak yang sedang aktif
    const targetChildId = (assigneeId === 'ALL') ? state.activeChildId : assigneeId;

    const success = await sendAction({
        action: 'approveTask', id: id, earnedStars: stars, childId: targetChildId
    });
    if (success) {
        shootConfetti();
        showToast("Approved! ⭐");
    }
}

async function rejectTask(id) {
    const success = await sendAction({ action: 'rejectTask', id: id });
    if (success) showToast("Returned.");
}

async function deleteTask(id) {
    if (!confirm("Delete?")) return;
    const success = await sendAction({ action: 'deleteTask', id: id });
    if (success) showToast("Deleted.");
}

// =========================================================
// FORMS & DYNAMICS
// =========================================================

// Dynamic UI for Time Limit (Hide 'lambat' if 0)
const elTaskTime = document.getElementById('task-time');
const elSlowRewardGroup = document.getElementById('slow-reward-group');
const lblFastReward = document.getElementById('lbl-fast-reward');

elTaskTime.addEventListener('input', () => {
    if (parseInt(elTaskTime.value) > 0) {
        elSlowRewardGroup.style.display = 'flex';
        lblFastReward.innerText = '⭐ Stars (Fast)';
    } else {
        elSlowRewardGroup.style.display = 'none';
        lblFastReward.innerText = '⭐ Stars Earned';
    }
});

// Form Tambah Tugas
document.getElementById('add-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const success = await sendAction({
        action: 'addTask',
        assigneeId: document.getElementById('task-assignee').value,
        taskName: document.getElementById('task-name').value,
        description: document.getElementById('task-desc').value,
        type: document.getElementById('task-type').value,
        timeLimitMin: elTaskTime.value,
        fastReward: document.getElementById('task-fast-reward').value,
        slowReward: document.getElementById('task-slow-reward').value
    });
    if (success) {
        showToast("Task added!");
        document.getElementById('add-task-form').reset();
        elSlowRewardGroup.style.display = 'none';
        lblFastReward.innerText = '⭐ Stars Earned';
    }
});

// Form Tambah Anak
document.getElementById('add-child-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const success = await sendAction({
        action: 'addChild',
        name: document.getElementById('new-child-name').value,
        icon: document.getElementById('new-child-icon').value
    });
    if (success) {
        showToast("Profile added!");
        document.getElementById('add-child-form').reset();
    }
});

// Avatar Picker Logic (Add Child)
const avatarOptions = document.querySelectorAll('#avatar-picker .avatar-option');
const iconInput = document.getElementById('new-child-icon');

avatarOptions.forEach(opt => {
    opt.addEventListener('click', () => {
        avatarOptions.forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        iconInput.value = opt.innerText;
    });
});

// Edit Child Logic
function openEditModal(id, name, icon) {
    document.getElementById('edit-child-id').value = id;
    document.getElementById('edit-child-name').value = name;
    document.getElementById('edit-child-icon').value = icon;
    
    const options = document.querySelectorAll('#edit-avatar-picker .avatar-option');
    options.forEach(o => {
        if(o.innerText === icon) {
            o.classList.add('selected');
        } else {
            o.classList.remove('selected');
        }
    });

    document.getElementById('edit-profile-modal').classList.remove('hidden');
}

document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-child-id').value;
    const name = document.getElementById('edit-child-name').value;
    const icon = document.getElementById('edit-child-icon').value;

    document.getElementById('edit-profile-modal').classList.add('hidden');
    
    const success = await sendAction({
        action: 'editChild',
        childId: id,
        name: name,
        icon: icon
    });
    if(success) {
        showToast("Profile updated!");
    }
});

document.getElementById('cancel-edit-btn').addEventListener('click', () => {
    document.getElementById('edit-profile-modal').classList.add('hidden');
});

const editAvatarOptions = document.querySelectorAll('#edit-avatar-picker .avatar-option');
const editIconInput = document.getElementById('edit-child-icon');

editAvatarOptions.forEach(opt => {
    opt.addEventListener('click', () => {
        editAvatarOptions.forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        editIconInput.value = opt.innerText;
    });
});

// =========================================================
// NAVIGASI & PIN MODAL
// =========================================================
const childView = document.getElementById('child-view');
const parentView = document.getElementById('parent-view');
const pinModal = document.getElementById('pin-modal');
const pinInput = document.getElementById('pin-input');

document.getElementById('parent-mode-btn').addEventListener('click', () => {
    pinModal.classList.remove('hidden');
    pinInput.value = '';
    pinInput.focus();
});

document.getElementById('cancel-pin-btn').addEventListener('click', () => {
    pinModal.classList.add('hidden');
});

document.getElementById('submit-pin-btn').addEventListener('click', () => {
    if (pinInput.value === state.pin || pinInput.value === "2323") {
        pinModal.classList.add('hidden');
        childView.classList.add('hidden');
        elProfilesContainer.classList.add('hidden');
        document.querySelector('.stars-container').classList.add('hidden');
        parentView.classList.remove('hidden');
    } else {
        alert("Incorrect PIN!");
        pinInput.value = '';
    }
});

// =========================================================
// NUMPAD LOGIC
// =========================================================
function typePin(num) {
    if (pinInput.value.length < 4) {
        pinInput.value += num;
    }
}

function deletePin() {
    pinInput.value = pinInput.value.slice(0, -1);
}

function clearPin() {
    pinInput.value = '';
}

document.getElementById('back-to-child-btn').addEventListener('click', () => {
    parentView.classList.add('hidden');
    childView.classList.remove('hidden');
    elProfilesContainer.classList.remove('hidden');
    document.querySelector('.stars-container').classList.remove('hidden');
});

// =========================================================
// UTILS & ANIMATIONS
// =========================================================
function showToast(message, duration = 3000) {
    toastEl.innerText = message;
    toastEl.classList.remove('hidden');
    // reset animation
    toastEl.style.animation = 'none';
    toastEl.offsetHeight;
    toastEl.style.animation = null;

    setTimeout(() => {
        toastEl.classList.add('hidden');
    }, duration);
}

function shootConfetti() {
    var myCanvas = document.getElementById('confetti-canvas');
    var myConfetti = confetti.create(myCanvas, { resize: true, useWorker: true });
    myConfetti({ particleCount: 150, spread: 180, origin: { y: 0.6 } });
}

init();
