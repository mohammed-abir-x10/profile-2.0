let currentDate = new Date();

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function makeCell(className, text) {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    return el;
}

// Render the calendar
function renderCalendar(date) {
    const calendarGrid = document.getElementById('calendarGrid');
    const monthYear = document.getElementById('monthYear');
    const year = date.getFullYear();
    const month = date.getMonth();

    calendarGrid.innerHTML = '';
    monthYear.textContent = `${MONTH_NAMES[month]} ${year}`;

    // Day headers
    DAY_NAMES.forEach(day => calendarGrid.appendChild(makeCell('day-header', day)));

    const startDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    // Days from the previous month (in correct ascending order)
    for (let i = startDay - 1; i >= 0; i--) {
        calendarGrid.appendChild(makeCell('calendar-day inactive', daysInPrevMonth - i));
    }

    // Current month's days
    const today = new Date();
    for (let day = 1; day <= daysInMonth; day++) {
        const isToday =
            day === today.getDate() &&
            month === today.getMonth() &&
            year === today.getFullYear();
        calendarGrid.appendChild(makeCell(isToday ? 'calendar-day today' : 'calendar-day', day));
    }

    // Days from the next month (fill up to 6 weeks)
    const remainingCells = 42 - (startDay + daysInMonth);
    for (let i = 1; i <= remainingCells; i++) {
        calendarGrid.appendChild(makeCell('calendar-day inactive', i));
    }
}

// Navigation: always jump from the 1st so days like the 31st never skip a month
document.getElementById('prevMonth').addEventListener('click', () => {
    currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    renderCalendar(currentDate);
});

document.getElementById('nextMonth').addEventListener('click', () => {
    currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
    renderCalendar(currentDate);
});

// ---------- Age Calculator ----------

// Don't allow future dates in the date picker
(function setMaxBirthDate() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    document.getElementById('birthDate').max =
        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
})();

document.getElementById('ageForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const value = document.getElementById('birthDate').value;
    const resultDiv = document.getElementById('result');

    if (!value) {
        resultDiv.textContent = 'Please select a valid date!';
        return;
    }

    // Parse as a local date (new Date("YYYY-MM-DD") is UTC and can shift by a day)
    const [y, m, d] = value.split('-').map(Number);
    const birthDate = new Date(y, m - 1, d);
    const today = new Date();

    if (birthDate > today) {
        resultDiv.textContent = 'Your birth date cannot be in the future!';
        return;
    }

    const age = calculateAge(birthDate, today);
    resultDiv.innerHTML =
        `Your age is: <span>${age.years} years</span>, ` +
        `<span>${age.months} months</span>, ` +
        `<span>${age.days} days</span>`;
});

// Add n months to a date, clamping the day (e.g. Jan 31 + 1 month = Feb 28/29)
function addMonths(date, n) {
    const first = new Date(date.getFullYear(), date.getMonth() + n, 1);
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay));
}

function calculateAge(birthDate, today) {
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    let totalMonths =
        (todayStart.getFullYear() - birthDate.getFullYear()) * 12 +
        (todayStart.getMonth() - birthDate.getMonth());

    let anchor = addMonths(birthDate, totalMonths);
    if (anchor > todayStart) {
        totalMonths--;
        anchor = addMonths(birthDate, totalMonths);
    }

    const days = Math.round((todayStart - anchor) / 86400000);
    return {
        years: Math.floor(totalMonths / 12),
        months: totalMonths % 12,
        days
    };
}

renderCalendar(currentDate);
