// ====== GLOBAL STATE ======
let tasks = [];        // active tasks (shown in main list)
let historyLog = [];   // permanent history (never deleted)
let lastDeletedTask = null;
let currentFilter = "all";

// ====== DOM ELEMENTS ======
const addBtn = document.getElementById("addBtn");
const taskInput = document.getElementById("taskInput");
const dueDateInput = document.getElementById("dueDate");
const taskList = document.getElementById("taskList");
const undoBtn = document.getElementById("undoBtn");
const filterButtons = document.querySelectorAll(".filter-btn");
const totalCountEl = document.getElementById("totalCount");
const completedCountEl = document.getElementById("completedCount");
const currentDateEl = document.getElementById("currentDate");
const currentTimeEl = document.getElementById("currentTime");

// History elements
const historyDateInput = document.getElementById("historyDate");
const historySearchBtn = document.getElementById("historySearchBtn");
const historyList = document.getElementById("historyList");

// Email reminder
const emailDateBtn = document.getElementById("emailDateBtn");

// ====== INIT ======
window.addEventListener("load", () => {
    loadFromStorage();
    renderTasks();
    updateHistory();          // show last 7 days history from historyLog
    updateDateTime();
    setInterval(updateDateTime, 1000);
});

// ====== DATE & CLOCK ======
function updateDateTime() {
    const now = new Date();

    const dateOptions = {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric"
    };
    currentDateEl.textContent = now.toLocaleDateString(undefined, dateOptions);

    const timeOptions = {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    };
    currentTimeEl.textContent = now.toLocaleTimeString(undefined, timeOptions);
}

// ====== STORAGE ======
function saveToStorage() {
    localStorage.setItem("tasks", JSON.stringify(tasks));
    localStorage.setItem("historyLog", JSON.stringify(historyLog));
}

function loadFromStorage() {
    const storedTasks = JSON.parse(localStorage.getItem("tasks")) || [];
    const storedHistory = JSON.parse(localStorage.getItem("historyLog")) || [];

    // Backwards compatibility for old format
    if (storedTasks.length > 0 && typeof storedTasks[0] === "string") {
        tasks = storedTasks.map(text => ({
            id: Date.now() + Math.random(),
            text,
            createdAt: Date.now(),
            completed: false,
            dueDate: getDateKey(Date.now())
        }));
    } else if (storedTasks.length > 0 && !storedTasks[0].hasOwnProperty("dueDate")) {
        tasks = storedTasks.map(t => ({
            ...t,
            dueDate: getDateKey(t.createdAt)
        }));
    } else {
        tasks = storedTasks;
    }

    // If no separate historyLog yet, build it from tasks once
    if (storedHistory.length === 0 && tasks.length > 0) {
        historyLog = tasks.map(t => ({ ...t }));
    } else {
        historyLog = storedHistory;
    }

    saveToStorage();
}

// ====== HELPERS ======
function createTaskObject(text, dueDateKey) {
    const now = Date.now();
    return {
        id: now + Math.random(),
        text,
        createdAt: now,
        completed: false,
        dueDate: dueDateKey || getDateKey(now)
    };
}

function formatDate(timestamp) {
    const d = new Date(timestamp);
    const options = {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    };
    return d.toLocaleString(undefined, options);
}

function formatDateOnlyFromKey(dateKey) {
    const d = new Date(dateKey);
    return d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function isToday(timestamp) {
    const d = new Date(timestamp);
    const now = new Date();

    return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
    );
}

function isInLast7Days(timestamp) {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    return timestamp >= now - sevenDaysMs;
}

// For grouping by date (YYYY-MM-DD)
function getDateKey(timestamp) {
    const d = new Date(timestamp);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

// ====== RENDER TASKS (ACTIVE TASKS LIST) ======
function renderTasks() {
    taskList.innerHTML = "";

    let filteredTasks = tasks;

    if (currentFilter === "today") {
        filteredTasks = tasks.filter(t => isToday(t.createdAt));
    } else if (currentFilter === "week") {
        filteredTasks = tasks.filter(t => isInLast7Days(t.createdAt));
    }

    filteredTasks
        .sort((a, b) => b.createdAt - a.createdAt)
        .forEach(task => {
            const li = document.createElement("li");
            li.className = "task-item";
            if (task.completed) {
                li.classList.add("completed");
            }

            const mainDiv = document.createElement("div");
            mainDiv.className = "task-main";

            const textSpan = document.createElement("span");
            textSpan.className = "task-text";
            textSpan.textContent = task.text;

            const createdSpan = document.createElement("span");
            createdSpan.className = "task-date";
            createdSpan.textContent = "Created: " + formatDate(task.createdAt);

            const dueSpan = document.createElement("span");
            dueSpan.className = "task-due";
            dueSpan.textContent = "Due: " + formatDateOnlyFromKey(task.dueDate);

            mainDiv.appendChild(textSpan);
            mainDiv.appendChild(createdSpan);
            mainDiv.appendChild(dueSpan);

            const deleteBtn = document.createElement("button");
            deleteBtn.className = "delete-btn";
            deleteBtn.textContent = "X";

            // Toggle complete when clicking on the text area
            mainDiv.addEventListener("click", () => {
                toggleTaskCompleted(task.id);
            });

            // Delete only when clicking the delete button
            deleteBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                deleteTask(task.id);
            });

            li.appendChild(mainDiv);
            li.appendChild(deleteBtn);

            taskList.appendChild(li);
        });

    updateSummary();
    updateUndoButton();
    updateHistory(); // refresh history (from historyLog) when tasks change
}

function updateSummary() {
    totalCountEl.textContent = tasks.length;
    const completedCount = tasks.filter(t => t.completed).length;
    completedCountEl.textContent = completedCount;
}

function updateUndoButton() {
    undoBtn.disabled = !lastDeletedTask;
}

// ====== HISTORY (ALWAYS USES historyLog) ======
function updateHistory(selectedDateKey = null) {
    historyList.innerHTML = "";

    let historyTasks;

    if (selectedDateKey) {
        // Tasks created on that specific date
        historyTasks = historyLog.filter(
            t => getDateKey(t.createdAt) === selectedDateKey
        );
    } else {
        // Default: last 7 days (based on createdAt)
        historyTasks = historyLog.filter(t => isInLast7Days(t.createdAt));
    }

    if (historyTasks.length === 0) {
        const li = document.createElement("li");
        li.className = "history-day";
        li.textContent = selectedDateKey
            ? "No tasks for this date."
            : "No activity in the last 7 days.";
        historyList.appendChild(li);
        return;
    }

    // Group by date
    const groups = {};
    historyTasks.forEach(task => {
        const key = getDateKey(task.createdAt);
        if (!groups[key]) groups[key] = [];
        groups[key].push(task);
    });

    const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    sortedDates.forEach(dateKey => {
        const li = document.createElement("li");
        li.className = "history-day";

        const dateTitle = document.createElement("div");
        dateTitle.className = "history-day-date";

        const d = new Date(dateKey);
        const pretty = d.toLocaleDateString(undefined, {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric"
        });
        dateTitle.textContent = pretty;
        dateTitle.dataset.dateKey = dateKey;

        // ✅ When you click a date in history:
        //    - sets calendar to that date
        //    - sets history search to that date
        //    - focuses input so you can add more tasks for that day
        dateTitle.addEventListener("click", () => {
            dueDateInput.value = dateKey;
            historyDateInput.value = dateKey;
            taskInput.focus();
            updateHistory(dateKey);
        });

        const tasksLine = document.createElement("div");
        tasksLine.className = "history-day-tasks";

        const texts = groups[dateKey].map(t => {
            const prefix = t.completed ? "✅" : "•";
            return `${prefix} ${t.text}`;
        });

        tasksLine.textContent = texts.join("   ");

        li.appendChild(dateTitle);
        li.appendChild(tasksLine);
        historyList.appendChild(li);
    });
}

// ====== ADD / TOGGLE / DELETE / UNDO ======
function addTask() {
    const text = taskInput.value.trim();
    if (!text) {
        alert("Please type a task.");
        return;
    }

    const dueKey = dueDateInput.value || null;
    const newTask = createTaskObject(text, dueKey);

    // Add to active tasks
    tasks.push(newTask);
    // Add to permanent history
    historyLog.push({ ...newTask });

    saveToStorage();
    taskInput.value = "";
    taskInput.focus();
    renderTasks();
}

function toggleTaskCompleted(id) {
    // Update active tasks
    tasks = tasks.map(task =>
        task.id === id ? { ...task, completed: !task.completed } : task
    );
    // Also update history log (so history shows ✅ for completed)
    historyLog = historyLog.map(task =>
        task.id === id ? { ...task, completed: !task.completed } : task
    );

    saveToStorage();
    renderTasks();
}

function deleteTask(id) {
    const taskToDelete = tasks.find(t => t.id === id);
    if (!taskToDelete) return;

    lastDeletedTask = taskToDelete;
    // Remove only from active tasks
    tasks = tasks.filter(t => t.id !== id);
    // DO NOT remove from historyLog so history still shows what you did

    saveToStorage();
    renderTasks();
}

function undoLastDelete() {
    if (!lastDeletedTask) return;

    tasks.push(lastDeletedTask);
    lastDeletedTask = null;
    saveToStorage();
    renderTasks();
}

// ====== EMAIL TASKS FOR SELECTED DATE (OR TOMORROW) ======
function emailTasksForSelectedDate() {
    let targetKey = dueDateInput.value;

    if (!targetKey) {
        // no date chosen: default to tomorrow
        const now = Date.now();
        const tomorrowMs = now + 24 * 60 * 60 * 1000;
        targetKey = getDateKey(tomorrowMs);
    }

    // Use historyLog so even deleted tasks still appear
    const tasksForDate = historyLog.filter(t => t.dueDate === targetKey);

    if (tasksForDate.length === 0) {
        alert("You have no tasks for this date in history.");
        return;
    }

    const subject = encodeURIComponent(
        "Tasks for " + formatDateOnlyFromKey(targetKey)
    );

    const lines = tasksForDate.map((t, index) => {
        const status = t.completed ? "[DONE]" : "[TODO]";
        return `${index + 1}. ${status} ${t.text}`;
    });

    const bodyText =
        "Here are your tasks for " +
        formatDateOnlyFromKey(targetKey) +
        ":\n\n" +
        lines.join("\n") +
        "\n\nSent from my To-Do List app.";

    const body = encodeURIComponent(bodyText);

    const mailtoLink = `mailto:?subject=${subject}&body=${body}`;

    // This opens your default email app.
    // If nothing happens, it means no email program is set up on your device.
    window.location.href = mailtoLink;
}

// ====== EVENT LISTENERS ======
addBtn.addEventListener("click", addTask);

taskInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
        addTask();
    }
});

undoBtn.addEventListener("click", undoLastDelete);

filterButtons.forEach(btn => {
    btn.addEventListener("click", () => {
        filterButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.getAttribute("data-filter");
        renderTasks();
    });
});

// History date search: when you press "Go"
historySearchBtn.addEventListener("click", () => {
    const value = historyDateInput.value; // "2025-12-09"
    if (!value) {
        updateHistory(null); // back to last 7 days
    } else {
        updateHistory(value);
    }
});

// Also allow pressing Enter on the history date input
historyDateInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
        historySearchBtn.click();
    }
});

// Email tasks for selected date / tomorrow
emailDateBtn.addEventListener("click", emailTasksForSelectedDate);
