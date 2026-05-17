const state = {
  date: new Date(),
  view: 'month',
  calType: 'greg',
  events: JSON.parse(localStorage.getItem('calendarEvents')) || {},
  holidays: {}
};

const grid = document.getElementById('daysGrid');
const display = document.getElementById('monthYearDisplay');

const hebDays = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י", "יא", "יב", "יג", "יד", "טו", "טז", "יז", "יח", "יט", "כ", "כא", "כב", "כג", "כד", "כה", "כו", "כז", "כח", "כט", "ל"];
const getHebDay = (d) => hebDays[new Intl.DateTimeFormat('he-u-ca-hebrew', {day:'numeric'}).format(d)] + "׳";
const hebMonthFormatter = new Intl.DateTimeFormat('he-IL-u-ca-hebrew-nu-hebr', { month: 'long', year: 'numeric' });
const hebFullFormatter = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { month: 'short' });

const fetchHolidays = async (year) => {
  if (state.holidays[year]) return;
  try {
    const res = await fetch(`https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=on&mod=on&nx=on&year=${year}&month=all&ss=on&mf=on&c=off`);
    const data = await res.json();
    state.holidays[year] = {};
    data.items.forEach(item => {
      if (!state.holidays[year][item.date]) state.holidays[year][item.date] = [];
      state.holidays[year][item.date].push(item.hebrew || item.title);
    });
    render();
  } catch (e) { console.error("Holiday fetch failed", e); }
};

const modal = {
  overlay: document.getElementById('modalOverlay'),
  msg: document.getElementById('modalMsg'),
  input: document.getElementById('modalInput'),
  cancel: document.getElementById('modalCancel'),
  confirm: document.getElementById('modalConfirm'),
  show(msg, type = 'alert', val = '') {
    return new Promise((res) => {
      this.msg.textContent = msg;
      this.input.style.display = type === 'prompt' ? 'block' : 'none';
      this.input.value = val;
      if (type === 'prompt') setTimeout(() => this.input.focus(), 10);
      this.cancel.style.display = type === 'alert' ? 'none' : 'block';
      this.overlay.style.display = 'flex';
      const done = (v) => {
        this.overlay.style.display = 'none';
        this.confirm.onclick = this.cancel.onclick = null;
        res(v);
      };
      this.confirm.onclick = () => done(type === 'prompt' ? this.input.value : true);
      this.cancel.onclick = () => done(type === 'prompt' ? null : false);
    });
  }
};

const calc = {
  getHebrewBounds(date) {
    let start = new Date(date);
    const label = hebMonthFormatter.format(date);
    while (hebMonthFormatter.format(new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1)) === label) {
      start.setDate(start.getDate() - 1);
    }
    let end = new Date(start), count = 0;
    while (hebMonthFormatter.format(end) === label) {
      end.setDate(end.getDate() + 1);
      count++;
    }
    return { start, length: count, label };
  }
};

const render = () => {
  grid.innerHTML = '';
  const y = state.date.getFullYear();
  fetchHolidays(y);
  state.view === 'month' ? renderMonth() : renderWeek();
};

const renderMonth = () => {
  if (state.calType === 'greg') {
    const y = state.date.getFullYear(), m = state.date.getMonth();
    const first = new Date(y, m, 1).getDay();
    display.textContent = new Date(y, m).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
    for (let i = 0; i < first; i++) grid.appendChild(Object.assign(document.createElement('div'), { className: 'day-cell empty' }));
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) createCell(new Date(y, m, d));
  } else {
    const { start, length, label } = calc.getHebrewBounds(state.date);
    display.textContent = label;
    for (let i = 0; i < start.getDay(); i++) grid.appendChild(Object.assign(document.createElement('div'), { className: 'day-cell empty' }));
    for (let d = 0; d < length; d++) {
      const date = new Date(start);
      date.setDate(start.getDate() + d);
      createCell(date);
    }
  }
};

const renderWeek = () => {
  const start = new Date(state.date);
  start.setDate(state.date.getDate() - state.date.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  display.textContent = `${start.getDate()} ב${start.toLocaleDateString('he-IL', { month: 'short' })} - ${end.getDate()} ב${end.toLocaleDateString('he-IL', { month: 'short', year: 'numeric' })}`;
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    createCell(d);
  }
};

const createCell = (date) => {
  const cell = document.createElement('div');
  cell.className = 'day-cell';
  const key = date.toISOString().split('T')[0];
  if (date.toDateString() === new Date().toDateString()) cell.classList.add('today');
  
  const hDay = getHebDay(date), hMonth = hebFullFormatter.format(date);
  cell.innerHTML = `<div class="date-numbers"><b>${date.getDate()}</b><small>${hDay} ${hMonth}</small></div>`;

  const holidayList = state.holidays[date.getFullYear()]?.[key];
  if (holidayList) {
    holidayList.forEach(name => {
      const h = Object.assign(document.createElement('div'), { className: 'holiday', textContent: name });
      cell.appendChild(h);
    });
  }

  if (state.events[key]) {
    state.events[key].forEach((text, i) => {
      const ev = Object.assign(document.createElement('div'), { className: 'event', textContent: text });
      ev.onclick = async (e) => {
        e.stopPropagation();
        if (await modal.show(`מחיקת "${text}"?`, 'confirm')) {
          state.events[key].splice(i, 1);
          if (!state.events[key].length) delete state.events[key];
          sync();
        }
      };
      cell.appendChild(ev);
    });
  }

  cell.onclick = async () => {
    const label = state.calType === 'heb' ? `${hDay} ${hMonth}` : date.toLocaleDateString('he-IL');
    const text = await modal.show(`אירוע ליום ${label}:`, 'prompt');
    if (text?.trim()) {
      if (!state.events[key]) state.events[key] = [];
      state.events[key].push(text.trim());
      sync();
    }
  };
  grid.appendChild(cell);
};

const sync = () => {
  localStorage.setItem('calendarEvents', JSON.stringify(state.events));
  render();
};

const move = (step) => {
  if (state.view === 'month') {
    if (state.calType === 'greg') state.date.setMonth(state.date.getMonth() + step);
    else {
      const { start, length } = calc.getHebrewBounds(state.date);
      state.date = new Date(start);
      state.date.setDate(start.getDate() + (step > 0 ? length + 1 : -1));
    }
  } else state.date.setDate(state.date.getDate() + (step * 7));
  render();
};

document.getElementById('prevBtn').onclick = () => move(-1);
document.getElementById('nextBtn').onclick = () => move(1);
document.getElementById('todayBtn').onclick = () => { state.date = new Date(); render(); };

document.getElementById('toggleViewBtn').onclick = (e) => {
  state.view = state.view === 'month' ? 'week' : 'month';
  e.target.textContent = state.view === 'month' ? 'תצוגה שבועית' : 'תצוגה חודשית';
  render();
};

document.getElementById('calTypeBtn').onclick = (e) => {
  state.calType = state.calType === 'greg' ? 'heb' : 'greg';
  e.target.textContent = state.calType === 'greg' ? 'לוח עברי' : 'לוח גרגוריאני';
  render();
};

document.getElementById('exportIcalBtn').onclick = () => {
  let ical = "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Calendar//HE\n";
  Object.entries(state.events).forEach(([date, list]) => {
    const dt = date.replace(/-/g, '');
    list.forEach(txt => {ical += `BEGIN:VEVENT\nDTSTART;VALUE=DATE:${dt}\nSUMMARY:${txt}\nEND:VEVENT\n`;});
  });
  ical += "END:VCALENDAR";
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([ical], { type: 'text/calendar' })),
    download: 'calendar.ics'
  });
  a.click();
};

window.onkeydown = (e) => {
  if (modal.overlay.style.display === 'flex') {
    if (e.key === 'Escape') modal.cancel.click();
    if (e.key === 'Enter') modal.confirm.click();
    return;
  }
  if (e.key === 'ArrowLeft') move(1);
  if (e.key === 'ArrowRight') move(-1);
  if (e.key === 't') document.getElementById('todayBtn').click();
};

render();
