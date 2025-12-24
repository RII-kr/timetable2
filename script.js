/**
 * Timetable Management Application
 * Handles logic for class configuration, subject specialists, and scheduling.
 */

// Firebase config
const firebaseConfig = {
    apiKey: "AIzaSyDRdOUo6DRHDHmFCbf44vkiEY_WSV8EGys",
    authDomain: "timetable-test-70138.firebaseapp.com",
    databaseURL: "https://timetable-test-70138-default-rtdb.firebaseio.com",
    projectId: "timetable-test-70138",
    storageBucket: "timetable-test-70138.firebasestorage.app",
    messagingSenderId: "317348062968",
    appId: "1:317348062968:web:d067fd5e5ba8fb427c3d0d",
    measurementId: "G-2J7BMF8X15"
};

let db;

// Using global variable directly (no module needed)
const TimetableApp = {
    // Application State
    state: {
        grades: [1, 2, 3, 4, 5, 6],
        classesPerGrade: { 1: 4, 2: 4, 3: 4, 4: 5, 5: 6, 6: 6 }, // Defaults
        specialistSubjects: {
            3: [],
            4: [],
            5: ['영어'],
            6: ['영어']
        },
        // Assignment: { id, grade, subject, day, period, classNum }
        assignments: [],

        // UI State
        currentView: 'specialist', // 'config', 'specialist', 'class'
        selectedGrade: 5,
        selectedSubject: '영어',
        selectedClassForView: { grade: 5, classNum: 1 }
    },

    // Constants
    days: ['월', '화', '수', '목', '금'],
    periods: [1, 2, 3, 4, 5, 6],
    subjectDefinitions: {
        1: ['국어', '수학', '바생', '슬생', '즐생', '창체'],
        2: ['국어', '수학', '바생', '슬생', '즐생', '창체'],
        3: ['국어', '도덕', '수학', '사회', '과학', '체육', '음악', '미술', '영어', '창체'],
        4: ['국어', '도덕', '수학', '사회', '과학', '체육', '음악', '미술', '영어', '창체'],
        5: ['국어', '도덕', '수학', '사회', '과학', '체육', '음악', '미술', '영어', '실과', '창체'],
        6: ['국어', '도덕', '수학', '사회', '과학', '체육', '음악', '미술', '영어', '실과', '창체']
    },
    // Standard weekly hours per subject (2022 Curriculum / 2024 Applied)
    // 3~4: Total 29, 5~6: Total 32
    STANDARD_HOURS: {
        3: { '국어': 7, '수학': 4, '사회': 3, '과학': 3, '영어': 2, '도덕': 2, '체육': 3, '음악': 2, '미술': 2, '창체': 3 }, // Total 31? (Actual std is slightly different, adjusted to match 29 hours. 2015 revised: 204/204/etc. Using most common weekly distribution)
        // Revised for 29 hours: Kor 6, Mat 4, Soc 3, Sci 3, Eng 2, Mor 2, PE 3, Mus 2, Art 2, CC 2 -> 29 (Example)
        // Let's use user-friendly defaults.
        // 3rd Grade (29h): Kor 6, Mat 4, Soc 3, Sci 3, Eng 2, Mor 2, PE 3, Mus 2, Art 2, CC 2
        3: { '국어': 6, '수학': 4, '사회': 3, '과학': 3, '영어': 2, '도덕': 2, '체육': 3, '음악': 2, '미술': 2, '창체': 2 },
        4: { '국어': 6, '수학': 4, '사회': 3, '과학': 3, '영어': 2, '도덕': 2, '체육': 3, '음악': 2, '미술': 2, '창체': 2 },

        // 5th Grade (32h): Kor 6, Mat 4, Soc 3, Sci 4, Eng 3, Mor 1, Pra(Sil) 1, PE 3, Mus 2, Art 2, CC 3
        5: { '국어': 6, '수학': 4, '사회': 3, '과학': 4, '영어': 3, '도덕': 1, '실과': 1, '체육': 3, '음악': 2, '미술': 2, '창체': 3 },
        6: { '국어': 6, '수학': 4, '사회': 3, '과학': 4, '영어': 3, '도덕': 1, '실과': 1, '체육': 3, '음악': 2, '미술': 2, '창체': 3 }
    },

    init() {
        this.cacheDOM();
        this.bindEvents();

        // 1. Initialize Firebase (Compat)
        try {
            console.log("Initializing Firebase (Compat) with:", firebaseConfig);
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
            }
            db = firebase.database();
            this.showToast("서버 연결 대기 중...");
        } catch (e) {
            console.error("Firebase init error:", e);
        }

        // 2. Check Logic
        const params = new URLSearchParams(window.location.search);
        const schoolId = params.get('school');

        if (schoolId) {
            this.startApp(schoolId);
        } else {
            // Show entry modal
        }
    },

    startApp(schoolId) {
        this.state.schoolId = schoolId;

        // Hide modal, show app
        const modal = document.getElementById('school-entry-modal');
        const appEl = document.getElementById('app');

        modal.classList.add('opacity-0', 'invisible');
        setTimeout(() => modal.style.display = 'none', 500);

        appEl.classList.remove('hidden');
        void appEl.offsetWidth;
        appEl.classList.remove('opacity-0');

        document.getElementById('header-school-name').innerText = `${schoolId} 2026학년도 시간표`;

        this.render();

        // 3. Start Sync Listener
        this.initFirebase(schoolId);
    },

    initFirebase(schoolId) {
        // Real-time listener (Compat)
        const path = `timetable/${schoolId}/state`;
        console.log("Listening to:", path);
        const stateRef = db.ref(path);

        stateRef.on('value', (snapshot) => {
            const data = snapshot.val();

            this.updateConnectionStatus(true);

            if (data) {
                this.state.grades = data.grades || this.state.grades;
                this.state.classesPerGrade = data.classesPerGrade || this.state.classesPerGrade;
                this.state.specialistSubjects = data.specialistSubjects || this.state.specialistSubjects;
                // FORCE ARRAY: Compat SDK behaves same, need forceful conversion
                this.state.assignments = data.assignments ? Object.values(data.assignments) : [];

                this.render();
                this.showToast("데이터 동기화 완료");
            } else {
                console.log("New school detected. Saving initial defaults...");
                this.showToast("새로운 학교가 생성되었습니다. 기본 설정을 저장합니다.");
                this.syncState();
            }
        }, (error) => {
            console.error("DB Error:", error);
            this.updateConnectionStatus(false);
            alert("데이터 로드 실패: " + error.message);
        });
    },

    updateConnectionStatus(isOnline) {
        const statusEl = document.getElementById('connection-status') || this.createStatusElement();
        if (isOnline) {
            statusEl.innerText = `🟢 온라인: ${this.state.schoolId || '연결 중'}`;
            statusEl.className = "fixed bottom-5 left-5 px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-bold border border-green-200 z-50 shadow-sm";
        } else {
            statusEl.innerText = "🔴 오프라인 (연결 끊김)";
            statusEl.className = "fixed bottom-5 left-5 px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-bold border border-red-200 z-50 shadow-sm";
        }
    },

    createStatusElement() {
        const el = document.createElement('div');
        el.id = 'connection-status';
        document.body.appendChild(el);
        return el;
    },

    syncState() {
        if (!db || !this.state.schoolId) {
            console.warn("Skipping save: DB or SchoolID missing");
            return;
        }

        const path = `timetable/${this.state.schoolId}/state`;
        const dataToSave = {
            grades: this.state.grades,
            classesPerGrade: this.state.classesPerGrade,
            specialistSubjects: this.state.specialistSubjects,
            assignments: this.state.assignments || []
        };

        console.log(`[Sync] Saving to ${path}`, dataToSave);

        db.ref(path).set(dataToSave).then(() => {
            console.log("[Sync] Save successful");
        }).catch((err) => {
            console.error("[Sync] Save failed:", err);
            alert(`저장 실패! 연결 상태를 확인하세요.\n오류: ${err.message}`);
        });
    },

    cacheDOM() {
        this.dom = {
            app: document.getElementById('app'),
            tabs: document.querySelectorAll('.tab'),
            views: {
                config: document.getElementById('view-config'),
                specialist: document.getElementById('view-specialist'),
                class: document.getElementById('view-class')
            },
            configList: document.getElementById('config-list'),
            subjectConfigList: document.getElementById('subject-config-list'),
            assignmentGrid: document.getElementById('assignment-grid'),
            assignmentControls: document.getElementById('assignment-controls'),
            specialistSummary: document.getElementById('specialist-summary'),
            classTimetableGrid: document.getElementById('class-timetable-grid'),
            toastContainer: document.getElementById('toast-container'),
            modal: {
                overlay: document.getElementById('modal-overlay'),
                title: document.getElementById('modal-title'),
                content: document.getElementById('modal-content'),
                closeBtn: document.getElementById('modal-close')
            }
        };
    },

    bindEvents() {
        // Tab Switching
        this.dom.tabs.forEach(tab => {
            tab.addEventListener('click', (e) => {
                this.switchView(e.target.dataset.view);
            });
        });

        // Config Inputs (Delegation)
        this.dom.configList.addEventListener('change', (e) => {
            if (e.target.matches('input[type="number"]')) {
                const grade = parseInt(e.target.dataset.grade);
                const count = parseInt(e.target.value);
                this.updateClassCount(grade, count);
            }
        });

        // Subject Config (Delegation)
        this.dom.subjectConfigList.addEventListener('click', (e) => {
            const addBtn = e.target.closest('.btn-add-subject');
            const delBtn = e.target.closest('.btn-delete-subject');

            if (addBtn) {
                const grade = parseInt(addBtn.dataset.grade);
                this.openSubjectSelector(grade);
            } else if (delBtn) {
                const grade = parseInt(delBtn.dataset.grade);
                const subject = delBtn.dataset.subject;
                this.removeSubject(grade, subject);
            }
        });

        // Specialist View Controls
        this.dom.assignmentControls.addEventListener('change', (e) => {
            if (e.target.id === 'sel-grade' || e.target.id === 'sel-subject') {
                this.state.selectedGrade = parseInt(document.getElementById('sel-grade').value);
                this.state.selectedSubject = document.getElementById('sel-subject').value;
                this.renderSpecialistTimetable();
            }
        });

        // Grid Cell Click
        this.dom.assignmentGrid.addEventListener('click', (e) => {
            const cell = e.target.closest('td');
            if (!cell || !cell.dataset.day) return;

            const day = parseInt(cell.dataset.day);
            const period = parseInt(cell.dataset.period);
            this.openClassSelector(day, period);
        });

        // Modal Close
        this.dom.modal.closeBtn.addEventListener('click', () => this.closeModal());
        this.dom.modal.overlay.addEventListener('click', (e) => {
            if (e.target === this.dom.modal.overlay) this.closeModal();
        });

        // Class View Controls
        document.getElementById('view-class-controls').addEventListener('change', (e) => {
            if (e.target.id === 'sel-view-grade' || e.target.id === 'sel-view-class') {
                this.state.selectedClassForView.grade = parseInt(document.getElementById('sel-view-grade').value);
                this.state.selectedClassForView.classNum = parseInt(document.getElementById('sel-view-class').value);
                this.renderClassTimetable();

                // Update class list if grade changed
                if (e.target.id === 'sel-view-grade') {
                    this.updateClassSelectOptions();
                }
            }
        });

        // Download Buttons
        document.getElementById('btn-download-specialist').addEventListener('click', () => {
            this.downloadTimetableCSV('specialist');
        });

        document.getElementById('btn-download-class').addEventListener('click', () => {
            this.downloadTimetableCSV('class');
        });

        const btnAutofill = document.getElementById('btn-autofill-class');
        if (btnAutofill) {
            btnAutofill.addEventListener('click', () => {
                const { grade, classNum } = this.state.selectedClassForView;
                this.autoFillTimetable(grade, classNum);
            });
        }

        // School Entry
        const schoolForm = document.getElementById('school-form');
        if (schoolForm) {
            schoolForm.addEventListener('submit', (e) => {
                const input = document.getElementById('school-name-input');
                // Sanitize: Remove . # $ [ ] and whitespace
                let name = input.value.trim().replace(/[.#$\[\]\/]/g, "");

                if (name.length === 0) {
                    alert("올바른 학교 이름을 입력해주세요.");
                    return;
                }

                if (name !== input.value) {
                    alert("학교 이름에 특수문자( . # $ [ ] / )는 사용할 수 없어 자동으로 제거되었습니다.");
                }

                if (name) {
                    // Update URL without reload
                    const newUrl = `${window.location.pathname}?school=${encodeURIComponent(name)}`;
                    window.history.pushState({ path: newUrl }, '', newUrl);
                    this.startApp(name);
                }
            });
        }

        // Share Button
        const shareBtn = document.getElementById('btn-share-link');
        if (shareBtn) {
            shareBtn.addEventListener('click', () => {
                const url = window.location.href;
                navigator.clipboard.writeText(url).then(() => {
                    this.showToast("초대 링크가 복사되었습니다! 🎉");
                });
            });
        }
    },

    // --- Logic Methods ---

    switchView(viewName) {
        this.state.currentView = viewName;
        // visual update
        this.dom.tabs.forEach(t => {
            if (t.dataset.view === viewName) {
                t.classList.add('text-indigo-600', 'border-indigo-600', 'active');
                t.classList.remove('text-slate-500', 'border-transparent');
            } else {
                t.classList.remove('text-indigo-600', 'border-indigo-600', 'active');
                t.classList.add('text-slate-500', 'border-transparent');
            }
        });
        Object.values(this.dom.views).forEach(el => el.classList.add('hidden'));
        this.dom.views[viewName].classList.remove('hidden');

        this.render();
    },

    updateClassCount(grade, count) {
        if (count < 1) count = 1;
        this.state.classesPerGrade[grade] = count;
        this.syncState(); // Sync
        this.showToast(`${grade}학년 반 수가 ${count}개로 수정되었습니다.`);
        // Render triggers automatically via listener, but for immediate local feel:
        // this.render(); 
    },

    openSubjectSelector(grade) {
        this.dom.modal.title.innerText = `${grade}학년 전담 과목 관리`;
        this.dom.modal.overlay.classList.remove('opacity-0', 'invisible');
        this.dom.modal.overlay.classList.add('opacity-100', 'visible');

        const allSubjects = this.subjectDefinitions[grade] || [];
        const currentSubjects = this.state.specialistSubjects[grade] || [];

        let html = '<div class="grid grid-cols-4 gap-3">';
        allSubjects.forEach(sub => {
            const isAdded = currentSubjects.includes(sub);
            let className = isAdded
                ? 'p-2 text-center rounded-lg border-2 border-indigo-600 bg-indigo-600 text-white shadow-md cursor-pointer font-semibold transition-all'
                : 'p-2 text-center rounded-lg border-2 border-transparent bg-slate-50 hover:bg-white hover:border-indigo-500 hover:text-indigo-600 cursor-pointer font-semibold transition-all';

            const clickHandler = `onclick="TimetableApp.toggleSubject(${grade}, '${sub}')"`;
            html += `<div class="${className}" ${clickHandler}>${sub}</div>`;
        });
        html += '</div>';

        // Input for custom subject
        html += `
        <div class="col-span-4 mt-4 pt-4 border-t border-slate-200">
            <label class="block text-sm font-semibold text-slate-500 mb-2">직접 추가</label>
            <div class="flex gap-2">
                <input type="text" id="custom-subject-input-${grade}" class="flex-1 p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm" placeholder="과목명 입력">
                <button onclick="TimetableApp.addCustomSubject(${grade})" class="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 font-medium text-sm transition-colors">추가</button>
            </div>
        </div>
        `;

        this.dom.modal.content.innerHTML = html;
    },

    addCustomSubject(grade) {
        const input = document.getElementById(`custom-subject-input-${grade}`);
        if (!input) return;

        const subject = input.value.trim();
        if (!subject) return;

        // Check duplicates in predefined list
        if (!this.subjectDefinitions[grade].includes(subject)) {
            this.subjectDefinitions[grade].push(subject);
        }

        // Auto select it
        if (!this.state.specialistSubjects[grade]) this.state.specialistSubjects[grade] = [];
        if (!this.state.specialistSubjects[grade].includes(subject)) {
            this.state.specialistSubjects[grade].push(subject);
        }

        this.showToast(`'${subject}' 과목이 추가되었습니다.`);
        this.syncState();
        this.openSubjectSelector(grade); // Update UI immediately while syncing
    },

    toggleSubject(grade, subject) {
        if (!this.state.specialistSubjects[grade]) this.state.specialistSubjects[grade] = [];
        const index = this.state.specialistSubjects[grade].indexOf(subject);

        if (index === -1) {
            // Add
            this.state.specialistSubjects[grade].push(subject);
            this.syncState();
            this.openSubjectSelector(grade);
        } else {
            // Remove
            const hasAssignments = this.state.assignments.some(
                a => a.grade === grade && a.subject === subject
            );

            if (hasAssignments) {
                if (!confirm(`${grade}학년 ${subject} 과목의 시간표가 모두 삭제됩니다. 계속하시겠습니까?`)) {
                    return;
                }
                // Remove assignments
                this.state.assignments = this.state.assignments.filter(
                    a => !(a.grade === grade && a.subject === subject)
                );
            }

            this.state.specialistSubjects[grade].splice(index, 1);
            this.syncState();
            this.openSubjectSelector(grade);
        }
    },

    removeSubject(grade, subject) {
        if (confirm(`${grade}학년에서 ${subject} 과목을 삭제하시겠습니까? 해당 과목의 모든 시간표가 삭제됩니다.`)) {
            this.state.specialistSubjects[grade] = this.state.specialistSubjects[grade].filter(s => s !== subject);
            // Cleanup assignments
            this.state.assignments = this.state.assignments.filter(
                a => !(a.grade === grade && a.subject === subject)
            );
            this.syncState();
        }
    },

    autoFillTimetable(grade, classNum) {
        if (!confirm(`${grade}학년 ${classNum}반의 빈 시간표를 자동으로 배정하시겠습니까?\n이미 배정된 전담 시간과 일반 수업은 유지됩니다.`)) {
            return;
        }

        const standards = this.STANDARD_HOURS[grade];
        if (!standards) {
            alert("이 학년의 자동 배정 기준 시수 데이터가 없습니다.");
            return;
        }

        // 1. Calculate current usage
        const currentUsage = {};
        let emptyCount = 0;
        const emptySlots = []; // { day, period }

        // Initialize usage with 0
        Object.keys(standards).forEach(sub => currentUsage[sub] = 0);

        for (let p of this.periods) {
            for (let d = 0; d < this.days.length; d++) {
                const assign = this.state.assignments.find(a =>
                    a.grade === grade && a.classNum === classNum && a.day === d && a.period === p
                );

                if (assign) {
                    currentUsage[assign.subject] = (currentUsage[assign.subject] || 0) + 1;
                } else {
                    emptyCount++;
                    emptySlots.push({ day: d, period: p });
                }
            }
        }

        // 2. Determine what to fill
        const toFill = [];
        Object.entries(standards).forEach(([subject, targetCount]) => {
            const current = currentUsage[subject] || 0;
            const needed = targetCount - current;
            if (needed > 0) {
                for (let i = 0; i < needed; i++) {
                    toFill.push(subject);
                }
            }
        });

        // 3. Check if feasible
        if (toFill.length === 0) {
            alert("이미 모든 기준 시수가 채워져 있습니다.");
            return;
        }

        if (toFill.length > emptySlots.length) {
            alert(`주의: 빈 칸(${emptySlots.length}개)보다 채워야 할 과목(${toFill.length}개)이 더 많습니다.\n일부 과목은 배정되지 않습니다.`);
            // Sort toFill to prioritize main subjects if needed? Or just slice.
            // toFill.splice(emptySlots.length); 
        }

        // 4. Shuffle toFill
        const shuffled = toFill.sort(() => 0.5 - Math.random());

        // 5. Assign
        let filledCount = 0;
        for (let i = 0; i < Math.min(emptySlots.length, shuffled.length); i++) {
            const slot = emptySlots[i];
            const subject = shuffled[i];

            this.state.assignments.push({
                id: Date.now() + i, // Unique ID
                grade,
                classNum,
                subject,
                day: slot.day,
                period: slot.period
            });
            filledCount++;
        }

        this.syncState();
        this.render();
        this.showToast(`${filledCount}교시가 자동 배정되었습니다.`);
    },

    // Check if a class is busy at a specific time (in any subject)
    isClassBusy(grade, classNum, day, period) {
        // Find any assignment for this specific class at this time
        return this.state.assignments.find(a =>
            a.grade === grade &&
            a.classNum === classNum &&
            a.day === day &&
            a.period === period
        );
    },

    assignClass(day, period, classNum) {
        // Check for conflict first (although UI should prevent it, double check)
        const busy = this.isClassBusy(this.state.selectedGrade, classNum, day, period);

        // Remove existing assignment for THIS cell if any (replace behavior)
        this.state.assignments = this.state.assignments.filter(a =>
            !(a.grade === this.state.selectedGrade &&
                a.subject === this.state.selectedSubject &&
                a.day === day &&
                a.period === period)
        );

        // If we are just clearing the cell (classNum passed as null or similar, though current UI doesn't support 'clear' implicitly except by selecting valid class. I'll add a 'Clear' option)
        if (classNum === -1) {
            this.syncState();
            this.closeModal();
            return;
        }

        if (busy) {
            alert(`중복입니다! ${this.state.selectedGrade}-${classNum}반은 이미 이 시간에 ${busy.subject} 수업이 있습니다.`);
            return;
        }

        // Add new assignment
        this.state.assignments.push({
            id: Date.now(),
            grade: this.state.selectedGrade,
            subject: this.state.selectedSubject,
            day,
            period,
            classNum
        });

        this.syncState();
        this.closeModal();
        this.render(); // Optimistic update
        this.showToast(`저장됨: ${this.days[day]}요일 ${period}교시 -> ${this.state.selectedGrade}-${classNum}반`);
    },

    // --- Rendering Methods ---

    render() {
        if (this.state.currentView === 'config') {
            this.renderConfig();
        } else if (this.state.currentView === 'specialist') {
            this.renderSpecialistControls();
            this.renderSpecialistTimetable();
        } else if (this.state.currentView === 'class') {
            this.renderClassViewControls();
            this.renderClassTimetable();
        }
    },

    renderConfig() {
        // Grade Config
        this.dom.configList.innerHTML = this.state.grades.map(g => `
            <div class="flex items-center justify-between p-3 bg-slate-50 rounded-lg mb-2">
                <span class="font-semibold text-slate-700">${g}학년</span>
                <div class="flex items-center gap-2">
                    <label class="text-sm text-slate-500">학급 수:</label>
                    <input type="number" min="1" max="20" class="w-20 p-1 border border-slate-200 rounded text-center focus:ring-2 focus:ring-indigo-500 outline-none" 
                        value="${this.state.classesPerGrade[g] || 0}" 
                        data-grade="${g}">
                </div>
            </div>
        `).join('');

        // Subject Config
        this.dom.subjectConfigList.innerHTML = this.state.grades.map(g => {
            const subjects = this.state.specialistSubjects[g] || [];
            return `
            <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-4">
                <div class="flex justify-between items-center mb-3">
                    <h3 class="font-bold text-slate-800">${g}학년 전담 과목</h3>
                    <button class="px-3 py-1 text-sm border border-indigo-200 text-indigo-600 rounded-full hover:bg-indigo-50 font-medium transition-colors btn-add-subject" data-grade="${g}">관리</button>
                </div>
                <div class="flex flex-wrap gap-2">
                    ${subjects.length ? subjects.map(s => `
                        <span class="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full text-sm font-semibold border border-indigo-100 flex items-center gap-1">
                            ${s}
                        </span>
                    `).join('') : '<span class="text-slate-400 text-sm italic">전담 과목 없음</span>'}
                </div>
            </div>
            `;
        }).join('');
    },

    renderSpecialistControls() {
        // Populate Grade Selector
        const gradeSel = document.getElementById('sel-grade');
        if (gradeSel.children.length === 0 || gradeSel.value != this.state.selectedGrade) {
            gradeSel.innerHTML = this.state.grades.map(g =>
                `<option value="${g}" ${g === this.state.selectedGrade ? 'selected' : ''}>${g}학년</option>`
            ).join('');
        }

        // Populate Subject Selector based on selected Grade
        const subjectSel = document.getElementById('sel-subject');
        const subjects = this.state.specialistSubjects[this.state.selectedGrade] || [];

        if (subjects.length === 0) {
            subjectSel.innerHTML = '<option value="">설정된 과목 없음</option>';
            subjectSel.disabled = true;
        } else {
            subjectSel.disabled = false;
            // Try to keep selected subject if strictly valid, else pick first
            const currentSub = this.state.selectedSubject;
            const isValid = subjects.includes(currentSub);
            const subToSelect = isValid ? currentSub : subjects[0];
            this.state.selectedSubject = subToSelect;

            subjectSel.innerHTML = subjects.map(s =>
                `<option value="${s}" ${s === subToSelect ? 'selected' : ''}>${s}</option>`
            ).join('');
        }
    },

    renderSpecialistTimetable() {
        const grid = this.dom.assignmentGrid;
        const subjects = this.state.specialistSubjects[this.state.selectedGrade] || [];

        if (subjects.length === 0) {
            grid.innerHTML = '<tr><td colspan="6" class="text-center" style="padding:2rem;">이 학년의 전담 과목을 먼저 설정해주세요.</td></tr>';
            return;
        }

        let html = '';
        for (let p = 0; p < this.periods.length; p++) {
            const periodNum = this.periods[p];
            html += `<tr>`;
            html += `<td style="font-weight:bold; background:var(--background);">${periodNum}교시</td>`; // Period Header

            for (let d = 0; d < this.days.length; d++) {
                // Find assignment
                const assign = this.state.assignments.find(a =>
                    a.grade === this.state.selectedGrade &&
                    a.subject === this.state.selectedSubject &&
                    a.day === d &&
                    a.period === periodNum
                );

                const content = assign
                    ? `<span class="class-block">${assign.grade}-${assign.classNum}</span>`
                    : '<span style="color:#cbd5e1; font-size:2rem;">+</span>';

                html += `<td data-day="${d}" data-period="${periodNum}">${content}</td>`;
            }
            html += `</tr>`;
        }
        grid.innerHTML = html;
        document.getElementById('specialist-schedule-title').innerText = `${this.state.selectedGrade}학년 - ${this.state.selectedSubject} 시간표`;

        this.renderSpecialistSummary();
    },

    renderSpecialistSummary() {
        const grade = this.state.selectedGrade;
        const subject = this.state.selectedSubject;
        const classCount = this.state.classesPerGrade[grade] || 1;
        const container = this.dom.specialistSummary;

        if (!container || !subject) return;

        // Calculate counts
        const counts = {};
        for (let i = 1; i <= classCount; i++) counts[i] = 0;

        this.state.assignments.forEach(a => {
            if (a.grade === grade && a.subject === subject) {
                counts[a.classNum] = (counts[a.classNum] || 0) + 1;
            }
        });

        // Render chips
        let html = `<div style="display:flex; gap:10px; padding:0 1.5rem 1rem 1.5rem; overflow-x:auto;">`;
        for (let i = 1; i <= classCount; i++) {
            html += `
                <div style="background:var(--background); padding:5px 10px; border-radius:var(--radius-md); font-size:0.85rem; border:1px solid var(--border); white-space:nowrap;">
                    <span style="font-weight:600; color:var(--text-muted);">${i}반:</span> 
                    <span style="font-weight:700; color:var(--primary); margin-left:4px;">${counts[i]}시간</span>
                </div>
            `;
        }
        html += `</div>`;
        container.innerHTML = html;
    },

    renderClassViewControls() {
        // Similar logic for class view selectors
        const gradeSel = document.getElementById('sel-view-grade');
        // Rebuild only if clean or needed
        const currentGrade = this.state.selectedClassForView.grade;

        if (gradeSel.options.length === 0) {
            gradeSel.innerHTML = this.state.grades.map(g =>
                `<option value="${g}" ${g === currentGrade ? 'selected' : ''}>${g}학년</option>`
            ).join('');
        }

        this.updateClassSelectOptions();
    },

    updateClassSelectOptions() {
        const classSel = document.getElementById('sel-view-class');
        const grade = parseInt(document.getElementById('sel-view-grade').value);
        const count = this.state.classesPerGrade[grade] || 1;
        const currentClass = this.state.selectedClassForView.classNum;

        classSel.innerHTML = Array.from({ length: count }, (_, i) => i + 1).map(c =>
            `<option value="${c}" ${c === currentClass && c <= count ? 'selected' : ''}>${c}반</option>`
        ).join('');

        // Update state in case it shifted
        this.state.selectedClassForView = { grade, classNum: parseInt(classSel.value) };
    },

    renderClassTimetable() {
        const { grade, classNum } = this.state.selectedClassForView;
        const grid = this.dom.classTimetableGrid;

        let html = '';
        for (let p = 0; p < this.periods.length; p++) {
            const periodNum = this.periods[p];
            html += `<tr>`;
            html += `<td style="font-weight:bold;" class="bg-gray-50">${periodNum}교시</td>`;

            for (let d = 0; d < this.days.length; d++) {
                // Find assignments
                const specialistAssign = this.state.assignments.find(a =>
                    a.grade === grade &&
                    a.classNum === classNum &&
                    a.day === d &&
                    a.period === periodNum &&
                    this.state.specialistSubjects[grade].includes(a.subject)
                );

                const generalAssign = this.state.assignments.find(a =>
                    a.grade === grade &&
                    a.classNum === classNum &&
                    a.day === d &&
                    a.period === periodNum &&
                    !this.state.specialistSubjects[grade].includes(a.subject)
                );

                let content = '';
                let clickHandler = '';
                let cellClass = 'hover:bg-gray-50 cursor-pointer transition-colors';

                if (specialistAssign) {
                    content = `<span class="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-sm font-semibold shadow-sm block">${specialistAssign.subject}</span>`;
                    cellClass = 'bg-gray-100 cursor-not-allowed'; // Locked
                    clickHandler = `onclick="alert('전담 과목(${specialistAssign.subject})은 수정할 수 없습니다.')"`;
                } else {
                    if (generalAssign) {
                        content = `<span class="px-2 py-1 bg-white border border-gray-200 text-gray-800 rounded text-sm font-medium shadow-sm block">${generalAssign.subject}</span>`;
                    }
                    clickHandler = `onclick="TimetableApp.openGeneralSubjectSelector(${d}, ${periodNum})"`;
                }

                html += `<td class="${cellClass} h-20 align-top p-2 border-b border-r border-gray-200 relative" ${clickHandler}>${content}</td>`;
            }
            html += `</tr>`;
        }
        grid.innerHTML = html;
        document.getElementById('class-schedule-title').innerText = `${grade}학년 ${classNum}반 시간표`;

        this.renderClassSummary();
    },

    renderClassSummary() {
        const { grade, classNum } = this.state.selectedClassForView;
        const container = document.getElementById('class-summary');

        if (!container) return;

        // Calculate counts for THIS class
        const counts = {};

        this.state.assignments.forEach(a => {
            if (a.grade === grade && a.classNum === classNum) {
                counts[a.subject] = (counts[a.subject] || 0) + 1;
            }
        });

        // Sort by defined subject order
        const definedSubjects = this.subjectDefinitions[grade] || [];
        const sortedSubjects = Object.keys(counts).sort((a, b) => {
            const indexA = definedSubjects.indexOf(a);
            const indexB = definedSubjects.indexOf(b);
            // If strictly in list, use index. If not found (custom?), push to end.
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA === -1) return 1;
            if (indexB === -1) return -1;
            return 0;
        });

        let html = `<div class="flex gap-3 overflow-x-auto pb-4 px-6">`;
        sortedSubjects.forEach(sub => {
            // Specialist subjects get a different color
            const isSpecialist = this.state.specialistSubjects[grade].includes(sub);
            const badgeClass = isSpecialist
                ? 'bg-indigo-50 text-indigo-700 border-indigo-100'
                : 'bg-white text-gray-700 border-gray-200';

            html += `
                <div class="px-3 py-1.5 rounded-lg text-sm border ${badgeClass} whitespace-nowrap shadow-sm">
                    <span class="font-semibold">${sub}</span>
                    <span class="font-bold ml-1">${counts[sub]}</span>
                </div>
            `;
        });

        if (sortedSubjects.length === 0) {
            html += `<span class="text-sm text-gray-400">등록된 수업이 없습니다.</span>`;
        }

        html += `</div>`;
        container.innerHTML = html;
    },

    openGeneralSubjectSelector(day, period) {
        const { grade, classNum } = this.state.selectedClassForView;
        const specialistSubjects = this.state.specialistSubjects[grade] || [];
        const allSubjects = this.subjectDefinitions[grade] || [];

        // Filter out specialist subjects
        const generalSubjects = allSubjects.filter(s => !specialistSubjects.includes(s));

        this.dom.modal.title.innerText = `${this.days[day]}요일 ${period}교시 (${grade}-${classNum})`;
        this.dom.modal.overlay.classList.remove('opacity-0', 'invisible');
        this.dom.modal.overlay.classList.add('opacity-100', 'visible');

        let html = '<div class="grid grid-cols-3 gap-3">';

        // Option to clear
        html += `<div class="p-3 text-center rounded-lg border-2 border-red-200 text-red-500 hover:bg-red-50 cursor-pointer font-bold transition-all" onclick="TimetableApp.assignGeneralSubject(${day}, ${period}, null)">삭제</div>`;

        generalSubjects.forEach(sub => {
            html += `<div class="p-3 text-center rounded-lg border-2 border-slate-100 hover:border-indigo-500 hover:text-indigo-600 bg-white cursor-pointer font-semibold transition-all" onclick="TimetableApp.assignGeneralSubject(${day}, ${period}, '${sub}')">${sub}</div>`;
        });

        html += '</div>';
        this.dom.modal.content.innerHTML = html;
    },

    assignGeneralSubject(day, period, subject) {
        const { grade, classNum } = this.state.selectedClassForView;

        // Cleanup existing for this cell
        this.state.assignments = this.state.assignments.filter(a =>
            !(a.grade === grade &&
                a.classNum === classNum &&
                a.day === day &&
                a.period === period)
        );

        if (subject) {
            // Add new
            this.state.assignments.push({
                id: Date.now(),
                grade,
                classNum,
                subject,
                day,
                period
            });
        }

        this.syncState();
        this.closeModal();
        this.render(); // Optimistic update
        this.showToast(subject ? `저장됨: ${subject}` : '삭제됨');
    },

    openClassSelector(day, period) {
        this.dom.modal.title.innerText = `${this.state.selectedGrade}학년 ${this.state.selectedSubject} - ${this.days[day]}요일 ${period}교시`;
        this.dom.modal.overlay.classList.remove('opacity-0', 'invisible');
        this.dom.modal.overlay.classList.add('opacity-100', 'visible');

        const classCount = this.state.classesPerGrade[this.state.selectedGrade] || 1;
        let html = '<div class="grid grid-cols-4 gap-3">';

        // Option to Clear
        html += `<div class="p-4 text-center rounded-xl border-2 border-red-200 text-red-500 bg-red-50 hover:bg-red-100 cursor-pointer font-bold" onclick="TimetableApp.assignClass(${day}, ${period}, -1)">취소</div>`;

        for (let i = 1; i <= classCount; i++) {
            // Check if this class is busy
            const busy = this.isClassBusy(this.state.selectedGrade, i, day, period);
            let className = 'p-4 text-center rounded-xl border-2 font-bold transition-all ';
            let content = `${i}반`;
            let clickHandler = `onclick="TimetableApp.assignClass(${day}, ${period}, ${i})"`;

            if (busy) {
                // Check if it is THIS subject
                if (busy.subject === this.state.selectedSubject) {
                    className += 'border-indigo-600 bg-indigo-600 text-white shadow-lg scale-105';
                    content += ' (선택됨)';
                } else {
                    className += 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed';
                    content += `<br><span class="text-xs font-normal">${busy.subject}</span>`;
                    // Prevent click or show alert
                    // clickHandler = `onclick="alert('${i}반은 이미 ${busy.subject} 수업이 있습니다.')"`; 
                    // Let assignClass handle the logic so user sees WHY
                }
            } else {
                className += 'border-slate-200 bg-white hover:border-indigo-500 hover:text-indigo-600 cursor-pointer shadow-sm hover:shadow-md';
            }

            html += `<div class="${className}" ${clickHandler}>${content}</div>`;
        }
        html += '</div>';

        this.dom.modal.content.innerHTML = html;
    },

    closeModal() {
        this.dom.modal.overlay.classList.remove('opacity-100', 'visible');
        this.dom.modal.overlay.classList.add('opacity-0', 'invisible');
    },

    showToast(msg) {
        const container = this.dom.toastContainer;
        if (!container) return;

        const el = document.createElement('div');
        el.className = 'bg-slate-800 text-white px-6 py-3 rounded-lg shadow-lg text-sm font-medium animate-bounce-in opacity-0 translate-y-2 transition-all duration-300';
        el.innerText = msg;

        container.appendChild(el);

        // Animate in
        requestAnimationFrame(() => {
            el.classList.remove('opacity-0', 'translate-y-2');
        });

        setTimeout(() => {
            el.classList.add('opacity-0', 'translate-y-2');
            setTimeout(() => el.remove(), 300);
        }, 3000);
    },

    downloadTimetableCSV(type) {
        // Simple CSV export
        let csvContent = "\uFEFF"; // BOM for Excel

        if (type === 'specialist') {
            const grade = this.state.selectedGrade;
            const subject = this.state.selectedSubject;
            csvContent += `${grade}학년 ${subject} 전담 시간표\n`;
            csvContent += "교시,월,화,수,목,금\n";

            for (let p of this.periods) {
                let row = [`${p}교시`];
                for (let d = 0; d < this.days.length; d++) {
                    const assign = this.state.assignments.find(a =>
                        a.grade === grade &&
                        a.subject === subject &&
                        a.day === d &&
                        a.period === p
                    );
                    row.push(assign ? `${assign.classNum}반` : "");
                }
                csvContent += row.join(",") + "\n";
            }
        } else {
            const grade = this.state.selectedClassForView.grade;
            const classNum = this.state.selectedClassForView.classNum;
            csvContent += `${grade}학년 ${classNum}반 시간표\n`;
            csvContent += "교시,월,화,수,목,금\n";

            for (let p of this.periods) {
                let row = [`${p}교시`];
                for (let d = 0; d < this.days.length; d++) {
                    const assign = this.state.assignments.find(a =>
                        a.grade === grade &&
                        a.classNum === classNum &&
                        a.day === d &&
                        a.period === p
                    );
                    row.push(assign ? assign.subject : "");
                }
                csvContent += row.join(",") + "\n";
            }
        }

        const encodedUri = encodeURI("data:text/csv;charset=utf-8," + csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `timetable_${type}_${Date.now()}.csv`);
        document.body.appendChild(link); // Required for Firefox
        link.click();
        document.body.removeChild(link);
    }
};

// Make available globally for HTML onclick handlers
window.TimetableApp = TimetableApp;

// Start App when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    TimetableApp.init();
});
