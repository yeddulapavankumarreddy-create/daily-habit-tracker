// HabitSphere Application State
const state = {
    habits: [],
    logs: {},
    currentDate: new Date() // Tracks the start of the week view
};

// Default Habit Definitions (includes the requested DSA & Aptitude schedules!)
const DEFAULT_HABITS = [
    { id: "habit_1", name: "Aptitude Training", category: "Mind", icon: "🎯", color: "violet", startTime: "00:00", endTime: "01:00", createdAt: Date.now() },
    { id: "habit_2", name: "Drink 3L Water", category: "Health", icon: "💧", color: "indigo", createdAt: Date.now() + 1 },
    { id: "habit_3", name: "Daily Workout", category: "Fitness", icon: "🏃‍♂️", color: "emerald", createdAt: Date.now() + 2 },
    { id: "habit_4", name: "Read 10 Pages", category: "Mind", icon: "📖", color: "rose", createdAt: Date.now() + 3 },
    { id: "habit_5", name: "DSA Practice", category: "Mind", icon: "💻", color: "amber", startTime: "22:00", endTime: "23:59", createdAt: Date.now() + 4 }
];

// Emojis for categories
const CATEGORY_PREFIXES = {
    Health: "💧",
    Fitness: "🏃‍♂️",
    Mind: "📖",
    Work: "💼",
    Routine: "🧹"
};

// Convert 24-hour time string ("HH:MM") to 12-hour format ("h:mm AM/PM")
function formatTime12Hour(timeStr) {
    if (!timeStr) return '';
    const parts = timeStr.split(':');
    if (parts.length !== 2) return timeStr;
    let hours = parseInt(parts[0], 10);
    const minutes = parts[1];
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12; // the hour '0' should be '12'
    return `${hours}:${minutes} ${ampm}`;
}

// Convert start and end times to a display range
function formatTimeRange(start, end) {
    if (!start) return '';
    if (!end) return formatTime12Hour(start);
    return `${formatTime12Hour(start)} - ${formatTime12Hour(end)}`;
}

// Sorts state.habits: scheduled chronologically first, then unscheduled by creation date
function sortStateHabits() {
    state.habits.sort((a, b) => {
        const hasA = !!a.startTime;
        const hasB = !!b.startTime;
        if (!hasA && !hasB) return a.createdAt - b.createdAt;
        if (!hasA) return 1;
        if (!hasB) return -1;
        return a.startTime.localeCompare(b.startTime);
    });
}

/* --- DATE UTILITIES --- */

// Parse "YYYY-MM-DD" local date string to a Date Object
function parseLocalDate(str) {
    const parts = str.split('-');
    if (parts.length !== 3) return new Date();
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
}

// Convert Date object to local "YYYY-MM-DD" string (safe from timezone shift)
function getLocalDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Get array of 7 Date objects corresponding to Monday-Sunday of target date
function getWeekDates(date) {
    const temp = new Date(date);
    const day = temp.getDay();
    // Monday is start of our week:
    // If day is 0 (Sunday), go back 6 days. Otherwise go back (day - 1) days.
    const distanceToMonday = day === 0 ? -6 : 1 - day;
    temp.setDate(temp.getDate() + distanceToMonday);
    
    const dates = [];
    for (let i = 0; i < 7; i++) {
        const nextDay = new Date(temp);
        nextDay.setDate(temp.getDate() + i);
        dates.push(nextDay);
    }
    return dates;
}

// Format Date as "July 13"
function formatDateLabelShort(date) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[date.getMonth()]} ${date.getDate()}`;
}

// Format Date Range for toolbar
function formatWeekRangeLabel(weekDates) {
    const start = weekDates[0];
    const end = weekDates[6];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    
    // Check if years or months are different
    if (start.getFullYear() !== end.getFullYear()) {
        return `${months[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()} - ${months[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
    }
    if (start.getMonth() !== end.getMonth()) {
        return `${months[start.getMonth()]} ${start.getDate()} - ${months[end.getMonth()]} ${end.getDate()}, ${start.getFullYear()}`;
    }
    return `${months[start.getMonth()]} ${start.getDate()} - ${end.getDate()}, ${start.getFullYear()}`;
}


/* --- LOCAL STORAGE STORAGE --- */

function saveToLocalStorage() {
    localStorage.setItem('habitsphere_habits', JSON.stringify(state.habits));
    localStorage.setItem('habitsphere_logs', JSON.stringify(state.logs));
}

function loadFromLocalStorage() {
    const storedHabits = localStorage.getItem('habitsphere_habits');
    const storedLogs = localStorage.getItem('habitsphere_logs');

    if (storedHabits) {
        state.habits = JSON.parse(storedHabits);
    } else {
        state.habits = [...DEFAULT_HABITS];
    }

    // Ensure loaded habits are sorted chronologically
    sortStateHabits();

    if (storedLogs) {
        state.logs = JSON.parse(storedLogs);
    } else {
        // Build mock history of completions for the past week to make the stats immediately interesting!
        state.logs = {};
        const today = new Date();
        for (let i = 1; i <= 7; i++) {
            const pastDate = new Date();
            pastDate.setDate(today.getDate() - i);
            const dateStr = getLocalDateString(pastDate);
            
            // Randomly check off some habits for mock data
            state.habits.forEach(habit => {
                if (Math.random() > 0.35) {
                    state.logs[`${habit.id}_${dateStr}`] = true;
                }
            });
        }
    }
    
    saveToLocalStorage();
}


/* --- CORE MATH ENGINE (METRICS & STREAKS) --- */

// Calculate overall metrics
function calculateMetrics() {
    const weekDates = getWeekDates(state.currentDate);
    const totalWeeklySlots = state.habits.length * 7;
    let checkedWeeklySlots = 0;
    
    // Today's Date String
    const todayStr = getLocalDateString(new Date());
    let activeHabitsCount = state.habits.length;
    let todayCheckedCount = 0;
    
    weekDates.forEach(date => {
        const dateKey = getLocalDateString(date);
        state.habits.forEach(habit => {
            if (state.logs[`${habit.id}_${dateKey}`]) {
                checkedWeeklySlots++;
            }
        });
    });
    
    state.habits.forEach(habit => {
        if (state.logs[`${habit.id}_${todayStr}`]) {
            todayCheckedCount++;
        }
    });

    const weeklyProgressPct = totalWeeklySlots > 0 ? Math.round((checkedWeeklySlots / totalWeeklySlots) * 100) : 0;
    const todayProgressPct = activeHabitsCount > 0 ? Math.round((todayCheckedCount / activeHabitsCount) * 100) : 0;
    
    // Calculate Streaks (Consolidated across all habits)
    // A streak is the number of consecutive days where AT LEAST ONE habit was checked off.
    const streakData = calculateStreak();
    
    return {
        weeklyProgress: weeklyProgressPct,
        todayProgress: todayProgressPct,
        activeHabits: activeHabitsCount,
        bestStreak: streakData.bestStreak,
        currentStreak: streakData.currentStreak
    };
}

// Detailed streak processing
function calculateStreak() {
    // Find all unique dates where at least one habit was completed
    const activeDates = new Set();
    
    Object.keys(state.logs).forEach(key => {
        if (state.logs[key] === true) {
            // Key is: habitId_YYYY-MM-DD
            const parts = key.split('_');
            if (parts.length >= 2) {
                // The last block is date
                const datePart = parts.slice(1).join('_');
                activeDates.add(datePart);
            }
        }
    });
    
    // Sort chronological order
    const sortedDates = Array.from(activeDates).sort();
    if (sortedDates.length === 0) {
        return { currentStreak: 0, bestStreak: 0 };
    }
    
    let bestStreak = 0;
    let currentStreak = 0;
    let runningStreak = 0;
    let prevDate = null;
    
    sortedDates.forEach(dateStr => {
        const currDate = parseLocalDate(dateStr);
        
        if (prevDate === null) {
            runningStreak = 1;
        } else {
            const diffTime = currDate - prevDate;
            const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
            
            if (diffDays === 1) {
                // Consecutive day
                runningStreak++;
            } else if (diffDays > 1) {
                // Streak broken
                runningStreak = 1;
            }
            // If diffDays is 0 (should not happen since Set is unique), do nothing
        }
        
        if (runningStreak > bestStreak) {
            bestStreak = runningStreak;
        }
        prevDate = currDate;
    });
    
    // Calculate Current Streak
    // Check if today or yesterday is completed to see if current streak is active
    const todayStr = getLocalDateString(new Date());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);
    
    if (activeDates.has(todayStr)) {
        // Current streak ends today
        currentStreak = calculateStreakFromAnchor(todayStr, activeDates);
    } else if (activeDates.has(yesterdayStr)) {
        // Current streak ends yesterday (user has not logged today yet)
        currentStreak = calculateStreakFromAnchor(yesterdayStr, activeDates);
    } else {
        currentStreak = 0;
    }
    
    // Make sure best streak is at least the current streak
    if (currentStreak > bestStreak) {
        bestStreak = currentStreak;
    }

    return { currentStreak, bestStreak };
}

// Walk backwards from anchor date to find consecutive checked days
function calculateStreakFromAnchor(anchorStr, activeDatesSet) {
    let count = 0;
    let target = parseLocalDate(anchorStr);
    
    while (true) {
        const checkStr = getLocalDateString(target);
        if (activeDatesSet.has(checkStr)) {
            count++;
            target.setDate(target.getDate() - 1); // Go back one day
        } else {
            break;
        }
    }
    return count;
}


/* --- RENDER DOM CONTROLLERS --- */

// Displays standard toast notices
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconSvg = '';
    if (type === 'success') {
        iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
    } else if (type === 'error') {
        iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    } else {
        iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
    }
    
    toast.innerHTML = `${iconSvg}<span>${message}</span>`;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// Re-renders the stats dashboard widgets
function updateDashboard() {
    const metrics = calculateMetrics();
    
    // Overall Radial Ring Animation
    const ring = document.getElementById('overall-progress-ring');
    const ringPctText = document.getElementById('overall-progress-percentage');
    if (ring && ringPctText) {
        const radius = ring.r.baseVal.value;
        const circumference = 2 * Math.PI * radius; // Approx 213.62
        const offset = circumference - (metrics.weeklyProgress / 100) * circumference;
        
        ring.style.strokeDasharray = circumference;
        ring.style.strokeDashoffset = offset;
        ringPctText.innerText = `${metrics.weeklyProgress}%`;
    }
    
    // Best Streak widget
    const bestStreakEl = document.getElementById('stat-best-streak');
    if (bestStreakEl) {
        bestStreakEl.innerText = `${metrics.bestStreak} day${metrics.bestStreak === 1 ? '' : 's'}`;
    }
    
    // Active habits widget
    const totalHabitsEl = document.getElementById('stat-total-habits');
    if (totalHabitsEl) {
        totalHabitsEl.innerText = metrics.activeHabits;
    }
    
    // Today's Progress widget
    const todayProgressEl = document.getElementById('stat-today-progress');
    const todayBarEl = document.getElementById('stat-today-bar');
    if (todayProgressEl && todayBarEl) {
        todayProgressEl.innerText = `${metrics.todayProgress}%`;
        todayBarEl.style.width = `${metrics.todayProgress}%`;
    }
}

// Main method to construct and inject the Spreadsheet table cells
function renderTable() {
    const tableHeaderRow = document.getElementById('table-header-row');
    const tableBody = document.getElementById('table-body');
    const tableSummaryRow = document.getElementById('table-summary-row');
    const emptyState = document.getElementById('empty-state');
    const tableWrapper = document.querySelector('.table-wrapper');
    
    if (state.habits.length === 0) {
        emptyState.classList.remove('hidden');
        tableWrapper.classList.add('hidden');
        return;
    } else {
        emptyState.classList.add('hidden');
        tableWrapper.classList.remove('hidden');
    }
    
    const weekDates = getWeekDates(state.currentDate);
    
    // 1. Render Table Headers
    const daysShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    let headerHTML = `<th class="col-habit-info">Habit Details</th>`;
    
    weekDates.forEach((date, index) => {
        const isToday = getLocalDateString(date) === getLocalDateString(new Date());
        const cellClass = isToday ? 'col-day today-hdr' : 'col-day';
        headerHTML += `
            <th class="${cellClass}">
                ${daysShort[index]} 
                <span class="date-lbl">${formatDateLabelShort(date)}</span>
            </th>
        `;
    });
    headerHTML += `
        <th class="col-progress">Progress</th>
        <th class="col-actions">Edit</th>
    `;
    tableHeaderRow.innerHTML = headerHTML;
    
    // 2. Render Table Body (Habit Rows)
    let bodyHTML = '';
    state.habits.forEach(habit => {
        let habitRowHTML = `<tr>`;
        
        // Col 1: Detail Cell
        let timeBadgeHTML = '';
        if (habit.startTime) {
            const timeRangeStr = formatTimeRange(habit.startTime, habit.endTime);
            timeBadgeHTML = `
                <div class="habit-time-lbl">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5">
                        <circle cx="12" cy="12" r="10"/>
                        <polyline points="12 6 12 12 16 14"/>
                    </svg>
                    <span>${timeRangeStr}</span>
                </div>
            `;
        }
        
        habitRowHTML += `
            <td class="col-habit-info">
                <div class="habit-cell-wrapper theme-${habit.color}">
                    <div class="habit-meta-icon" style="border-color: var(--clr-${habit.color}); color: var(--clr-${habit.color}); background-color: var(--clr-${habit.color}-bg);">
                        ${habit.icon || '🎯'}
                    </div>
                    <div class="habit-details-text">
                        <span class="habit-title-lbl">${habit.name}</span>
                        <span class="habit-category-lbl">${habit.category}</span>
                        ${timeBadgeHTML}
                    </div>
                </div>
            </td>
        `;
        
        // Cols 2-8: Checkbox Grid
        let completedCount = 0;
        weekDates.forEach(date => {
            const dateKey = getLocalDateString(date);
            const isCompleted = state.logs[`${habit.id}_${dateKey}`] || false;
            if (isCompleted) completedCount++;
            
            const uniqueId = `check_${habit.id}_${dateKey}`;
            habitRowHTML += `
                <td class="checkbox-cell theme-${habit.color}">
                    <label class="custom-checkbox" for="${uniqueId}">
                        <input type="checkbox" id="${uniqueId}" 
                            data-habit-id="${habit.id}" 
                            data-date-str="${dateKey}"
                            ${isCompleted ? 'checked' : ''}
                            onchange="toggleHabitLog(this)">
                        <span class="checkbox-visual">
                            <svg viewBox="0 0 24 24" width="0" height="0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="20 6 9 17 4 12"/>
                            </svg>
                        </span>
                    </label>
                </td>
            `;
        });
        
        // Col 9: Habit Progress Percent
        const progressPct = Math.round((completedCount / 7) * 100);
        habitRowHTML += `
            <td class="col-progress">
                <div class="progress-cell-wrapper theme-${habit.color}">
                    <div class="progress-number">${completedCount}/7 (${progressPct}%)</div>
                    <div class="progress-track">
                        <div class="progress-fill" style="width: ${progressPct}%"></div>
                    </div>
                </div>
            </td>
        `;
        
        // Col 10: Edit Action Button
        habitRowHTML += `
            <td class="col-actions">
                <button class="btn-edit-habit" onclick="openEditHabitModal('${habit.id}')" title="Configure Habit">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="3"/>
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                    </svg>
                </button>
            </td>
        `;
        
        habitRowHTML += `</tr>`;
        bodyHTML += habitRowHTML;
    });
    tableBody.innerHTML = bodyHTML;
    
    // 3. Render Footer Summary Row (Daily Completion percentages)
    let footerHTML = `
        <td class="col-habit-info" style="font-weight: 700; text-align: right; text-transform: uppercase; font-size: 0.75rem; letter-spacing: 0.5px;">
            Daily Completion
        </td>
    `;
    
    weekDates.forEach(date => {
        const dateKey = getLocalDateString(date);
        let checkedCount = 0;
        state.habits.forEach(habit => {
            if (state.logs[`${habit.id}_${dateKey}`]) {
                checkedCount++;
            }
        });
        
        const dayPct = state.habits.length > 0 ? Math.round((checkedCount / state.habits.length) * 100) : 0;
        footerHTML += `
            <td>
                <span class="day-completion-val">${dayPct}%</span>
                <span class="day-completion-sub">${checkedCount}/${state.habits.length} checked</span>
            </td>
        `;
    });
    
    footerHTML += `<td colspan="2"></td>`; // Empty spacers for Progress & Actions in footer
    tableSummaryRow.innerHTML = footerHTML;
}

// Render dynamic elements
function render() {
    // Current week dates array
    const weekDates = getWeekDates(state.currentDate);
    
    // Label week range in the header
    const rangeLabel = document.getElementById('week-range-label');
    if (rangeLabel) {
        rangeLabel.innerText = formatWeekRangeLabel(weekDates);
    }
    
    renderTable();
    updateDashboard();
}

// Toggle habit checked status when clicked in spreadsheet
window.toggleHabitLog = function(checkboxEl) {
    const habitId = checkboxEl.getAttribute('data-habit-id');
    const dateStr = checkboxEl.getAttribute('data-date-str');
    const isChecked = checkboxEl.checked;
    
    const logKey = `${habitId}_${dateStr}`;
    
    if (isChecked) {
        state.logs[logKey] = true;
    } else {
        delete state.logs[logKey];
    }
    
    saveToLocalStorage();
    
    // Refresh calculations and update UI parts locally without rebuilding table structure
    updateDashboard();
    
    // Recalculate and update progress cell for this row
    const row = checkboxEl.closest('tr');
    if (row) {
        // Recount checks for this habit row in this current week range
        const weekDates = getWeekDates(state.currentDate);
        let completedCount = 0;
        
        weekDates.forEach(date => {
            const key = `${habitId}_${getLocalDateString(date)}`;
            if (state.logs[key]) completedCount++;
        });
        
        const progressPct = Math.round((completedCount / 7) * 100);
        const progressNumEl = row.querySelector('.progress-number');
        const progressFillEl = row.querySelector('.progress-fill');
        
        if (progressNumEl) progressNumEl.innerText = `${completedCount}/7 (${progressPct}%)`;
        if (progressFillEl) progressFillEl.style.width = `${progressPct}%`;
    }
    
    // Re-render summary row (footer rates)
    const tableSummaryRow = document.getElementById('table-summary-row');
    const weekDates = getWeekDates(state.currentDate);
    let footerHTML = `
        <td class="col-habit-info" style="font-weight: 700; text-align: right; text-transform: uppercase; font-size: 0.75rem; letter-spacing: 0.5px;">
            Daily Completion
        </td>
    `;
    weekDates.forEach(date => {
        const dateKey = getLocalDateString(date);
        let checkedCount = 0;
        state.habits.forEach(habit => {
            if (state.logs[`${habit.id}_${dateKey}`]) {
                checkedCount++;
            }
        });
        const dayPct = state.habits.length > 0 ? Math.round((checkedCount / state.habits.length) * 100) : 0;
        footerHTML += `
            <td>
                <span class="day-completion-val">${dayPct}%</span>
                <span class="day-completion-sub">${checkedCount}/${state.habits.length} checked</span>
            </td>
        `;
    });
    footerHTML += `<td colspan="2"></td>`;
    tableSummaryRow.innerHTML = footerHTML;
};


/* --- MODAL FORMS MANAGEMENT (ADD / EDIT HABIT) --- */

const modalOverlay = document.getElementById('habit-modal');
const habitForm = document.getElementById('habit-form');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCancelModal = document.getElementById('btn-cancel-modal');
const btnDeleteHabit = document.getElementById('btn-delete-habit');
const modalTitle = document.getElementById('modal-title');
const btnSaveHabit = document.getElementById('btn-save-habit');

// Field references
const inputHabitId = document.getElementById('modal-habit-id');
const inputHabitName = document.getElementById('habit-name');
const selectHabitCategory = document.getElementById('habit-category');
const selectHabitIcon = document.getElementById('habit-icon');
const checkboxHasTime = document.getElementById('habit-has-time');
const timeInputsRow = document.getElementById('time-inputs-row');
const inputStartTime = document.getElementById('habit-start-time');
const inputEndTime = document.getElementById('habit-end-time');

// Toggle time fields visibility
if (checkboxHasTime) {
    checkboxHasTime.addEventListener('change', (e) => {
        if (e.target.checked) {
            timeInputsRow.classList.remove('hidden');
        } else {
            timeInputsRow.classList.add('hidden');
            inputStartTime.value = '';
            inputEndTime.value = '';
        }
    });
}

// Sync Category select element with matching emoji selector
if (selectHabitCategory && selectHabitIcon) {
    selectHabitCategory.addEventListener('change', (e) => {
        const category = e.target.value;
        // Auto-select standard icon for this category to speed up creation
        if (category === 'Health') selectHabitIcon.value = '💧';
        else if (category === 'Fitness') selectHabitIcon.value = '🏃‍♂️';
        else if (category === 'Mind') selectHabitIcon.value = '📖';
        else if (category === 'Work') selectHabitIcon.value = '💻';
        else if (category === 'Routine') selectHabitIcon.value = '🧹';
    });
}

function openAddHabitModal() {
    if (!modalOverlay || !habitForm) return;
    
    // Clear inputs and reset modal mode
    habitForm.reset();
    inputHabitId.value = '';
    modalTitle.innerText = 'Create New Habit';
    btnSaveHabit.innerText = 'Create Habit';
    btnDeleteHabit.classList.add('hidden');
    
    // Clear time picker fields
    checkboxHasTime.checked = false;
    timeInputsRow.classList.add('hidden');
    inputStartTime.value = '';
    inputEndTime.value = '';
    
    modalOverlay.classList.remove('hidden');
    inputHabitName.focus();
}

window.openEditHabitModal = function(habitId) {
    if (!modalOverlay || !habitForm) return;
    
    const habit = state.habits.find(h => h.id === habitId);
    if (!habit) return;
    
    // Populate form data
    inputHabitId.value = habit.id;
    inputHabitName.value = habit.name;
    selectHabitCategory.value = habit.category;
    selectHabitIcon.value = habit.icon || '🎯';
    
    // Check correct radio color input
    const radioColor = habitForm.querySelector(`input[name="habit-color"][value="${habit.color}"]`);
    if (radioColor) radioColor.checked = true;
    
    // Bind time inputs
    if (habit.startTime) {
        checkboxHasTime.checked = true;
        timeInputsRow.classList.remove('hidden');
        inputStartTime.value = habit.startTime;
        inputEndTime.value = habit.endTime || '';
    } else {
        checkboxHasTime.checked = false;
        timeInputsRow.classList.add('hidden');
        inputStartTime.value = '';
        inputEndTime.value = '';
    }
    
    modalTitle.innerText = 'Configure Habit';
    btnSaveHabit.innerText = 'Save Changes';
    btnDeleteHabit.classList.remove('hidden');
    
    modalOverlay.classList.remove('hidden');
    inputHabitName.focus();
};

function closeModal() {
    if (modalOverlay) {
        modalOverlay.classList.add('hidden');
    }
}

// Deletes a habit and all associated logged checkpoints
if (btnDeleteHabit) {
    btnDeleteHabit.addEventListener('click', () => {
        const id = inputHabitId.value;
        if (!id) return;
        
        if (confirm("Are you sure you want to remove this habit and all its logged history?")) {
            // Remove habit definition
            state.habits = state.habits.filter(h => h.id !== id);
            
            // Clean up logs keys starting with this ID
            Object.keys(state.logs).forEach(key => {
                if (key.startsWith(`${id}_`)) {
                    delete state.logs[key];
                }
            });
            
            saveToLocalStorage();
            render();
            closeModal();
            showToast("Habit deleted successfully", "info");
        }
    });
}

// Handle Form Submission (Create or Edit saving)
if (habitForm) {
    habitForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const id = inputHabitId.value;
        const name = inputHabitName.value.trim();
        const category = selectHabitCategory.value;
        const icon = selectHabitIcon.value;
        const hasTime = checkboxHasTime.checked;
        const startTime = hasTime ? inputStartTime.value : '';
        const endTime = hasTime ? inputEndTime.value : '';
        
        // Find checked radio color
        const checkedColorInput = habitForm.querySelector('input[name="habit-color"]:checked');
        const color = checkedColorInput ? checkedColorInput.value : 'indigo';
        
        if (id) {
            // Edit existing habit
            const habitIndex = state.habits.findIndex(h => h.id === id);
            if (habitIndex !== -1) {
                state.habits[habitIndex] = {
                    ...state.habits[habitIndex],
                    name,
                    category,
                    icon,
                    color,
                    startTime,
                    endTime
                };
                showToast("Habit updated successfully", "success");
            }
        } else {
            // Create new habit
            const newHabit = {
                id: `habit_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                name,
                category,
                icon,
                color,
                startTime,
                endTime,
                createdAt: Date.now()
            };
            state.habits.push(newHabit);
            showToast(`"${name}" added to tracker`, "success");
        }
        
        sortStateHabits();
        saveToLocalStorage();
        render();
        closeModal();
    });
}


/* --- EXCEL SPREADSHEET EXPORT LOGIC --- */

function exportToExcel() {
    if (state.habits.length === 0) {
        showToast("Create a habit first before exporting!", "error");
        return;
    }
    
    try {
        const wb = XLSX.utils.book_new();
        const weekDates = getWeekDates(state.currentDate);
        
        const weekStartLabel = formatDateLabelShort(weekDates[0]);
        const weekEndLabel = formatDateLabelShort(weekDates[6]);
        const currentYear = weekDates[0].getFullYear();
        
        // --- 1. SHEET ONE: Weekly Grid View ---
        const wsGridData = [];
        wsGridData.push(["HABITSPHERE DAILY PROGRESS SPREADSHEET"]);
        wsGridData.push([`Week Range: ${weekStartLabel} - ${weekEndLabel}, ${currentYear}`]);
        wsGridData.push([]); // blank divider
        
        // Header columns
        const headers = ["Habit Title", "Category", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Weekly Completion (%)"];
        wsGridData.push(headers);
        
        state.habits.forEach(habit => {
            let excelHabitName = habit.name;
            if (habit.startTime) {
                const timeRange = formatTimeRange(habit.startTime, habit.endTime);
                excelHabitName += ` (${timeRange})`;
            }
            
            const row = [excelHabitName, habit.category];
            let checkCount = 0;
            
            weekDates.forEach(date => {
                const dateKey = getLocalDateString(date);
                const completed = state.logs[`${habit.id}_${dateKey}`] || false;
                row.push(completed ? "✓" : "");
                if (completed) checkCount++;
            });
            
            const pct = Math.round((checkCount / 7) * 100);
            row.push(`${pct}%`);
            wsGridData.push(row);
        });
        
        // Bottom summary row
        wsGridData.push([]); // empty line
        const summaryRow = ["Daily Progress Rate", ""];
        weekDates.forEach(date => {
            const dateKey = getLocalDateString(date);
            let checkedOnDay = 0;
            state.habits.forEach(habit => {
                if (state.logs[`${habit.id}_${dateKey}`]) checkedOnDay++;
            });
            const dayPct = state.habits.length > 0 ? Math.round((checkedOnDay / state.habits.length) * 100) : 0;
            summaryRow.push(`${dayPct}%`);
        });
        summaryRow.push(""); // empty percentage cell
        wsGridData.push(summaryRow);
        
        const wsGrid = XLSX.utils.aoa_to_sheet(wsGridData);
        
        // Add formatting (column widths)
        wsGrid["!cols"] = [
            { wch: 26 }, // Title
            { wch: 14 }, // Category
            { wch: 8 },  // Mon
            { wch: 8 },  // Tue
            { wch: 8 },  // Wed
            { wch: 8 },  // Thu
            { wch: 8 },  // Fri
            { wch: 8 },  // Sat
            { wch: 8 },  // Sun
            { wch: 20 }  // Progress Pct
        ];
        
        XLSX.utils.book_append_sheet(wb, wsGrid, "Weekly Sheet View");
        
        // --- 2. SHEET TWO: Complete Database Log ---
        // Helpful for building custom formulas, analytics, and Pivot tables inside Excel
        const wsLogData = [
            ["Date Logged", "Habit Identifier", "Habit Title", "Category Area", "Status Value"]
        ];
        
        // Gather unique logged dates in chronological order
        const loggedDates = new Set();
        Object.keys(state.logs).forEach(key => {
            if (state.logs[key] === true) {
                const parts = key.split('_');
                if (parts.length >= 2) {
                    const datePart = parts.slice(1).join('_');
                    loggedDates.add(datePart);
                }
            }
        });
        
        // Sort dates ascending
        const sortedDates = Array.from(loggedDates).sort();
        
        if (sortedDates.length === 0) {
            wsLogData.push(["No logs recorded yet", "", "", "", ""]);
        } else {
            sortedDates.forEach(dateStr => {
                state.habits.forEach(habit => {
                    const isChecked = state.logs[`${habit.id}_${dateStr}`] || false;
                    wsLogData.push([
                        dateStr,
                        habit.id,
                        habit.name,
                        habit.category,
                        isChecked ? "COMPLETED" : "INCOMPLETE"
                    ]);
                });
            });
        }
        
        const wsLog = XLSX.utils.aoa_to_sheet(wsLogData);
        
        wsLog["!cols"] = [
            { wch: 15 }, // Date
            { wch: 16 }, // ID
            { wch: 26 }, // Title
            { wch: 15 }, // Category
            { wch: 15 }  // Status
        ];
        
        XLSX.utils.book_append_sheet(wb, wsLog, "Raw History Log");
        
        // Save Excel file output
        const fileDateStr = getLocalDateString(state.currentDate);
        XLSX.writeFile(wb, `HabitSphere_Tracker_${fileDateStr}.xlsx`);
        showToast("Excel spreadsheet generated successfully!", "success");
    } catch (e) {
        console.error("Failed Excel generation", e);
        showToast("Error creating spreadsheet file", "error");
    }
}


/* --- EVENT LISTENERS INITIALIZATION --- */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Load application data
    loadFromLocalStorage();
    
    // 2. Toolbar & Navigation actions
    const btnPrevWeek = document.getElementById('btn-prev-week');
    const btnNextWeek = document.getElementById('btn-next-week');
    const btnTodayWeek = document.getElementById('btn-current-week');
    const btnExportExcel = document.getElementById('btn-export');
    const btnAddHabitTrigger = document.getElementById('btn-add-habit-trigger');
    
    if (btnPrevWeek) {
        btnPrevWeek.addEventListener('click', () => {
            // Shift current date back by 7 days
            state.currentDate.setDate(state.currentDate.getDate() - 7);
            render();
        });
    }
    
    if (btnNextWeek) {
        btnNextWeek.addEventListener('click', () => {
            // Shift current date forward by 7 days
            state.currentDate.setDate(state.currentDate.getDate() + 7);
            render();
        });
    }
    
    if (btnTodayWeek) {
        btnTodayWeek.addEventListener('click', () => {
            state.currentDate = new Date();
            render();
            showToast("Moved to the current week", "info");
        });
    }
    
    if (btnExportExcel) {
        btnExportExcel.addEventListener('click', exportToExcel);
    }
    
    if (btnAddHabitTrigger) {
        btnAddHabitTrigger.addEventListener('click', openAddHabitModal);
    }
    
    // Modal cancellation listeners
    if (btnCloseModal) btnCloseModal.addEventListener('click', closeModal);
    if (btnCancelModal) btnCancelModal.addEventListener('click', closeModal);
    
    // Close modal if user clicks outside of modal container
    if (modalOverlay) {
        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) {
                closeModal();
            }
        });
    }
    
    // Keybind listeners: Escape to close modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalOverlay && !modalOverlay.classList.contains('hidden')) {
            closeModal();
        }
    });
    
    // Global exposing
    window.openAddHabitModal = openAddHabitModal;
    
    // 3. Kickoff Render cycle
    render();
    showToast("Habit tracker initialized", "info");
});
