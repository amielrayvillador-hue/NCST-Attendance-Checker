// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyBrN2rq67IDiixRAzj8MfP0LlLptd4hHsY",
  authDomain: "attendance-checker-8a02a.firebaseapp.com",
  projectId: "attendance-checker-8a02a",
  storageBucket: "attendance-checker-8a02a.firebasestorage.app",
  messagingSenderId: "509733654764",
  appId: "1:509733654764:web:e6f93dc63a7e6dd38fd5c9",
  measurementId: "G-J81D1HBP6R"
};

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();

// ==========================================
// GLOBAL VARIABLES & STATE MANAGEMENT
// ==========================================

let html5QrcodeScanner = null;
let classStartTime = null;
let currentUser = null;
let activeSectionId = null;
let activeTimeSetId = null;
let sections = [];
let timeSets = [];

// ==========================================
// 2. AUTHENTICATION & INITIALIZATION
// ==========================================

auth.onAuthStateChanged(user => {
    if (user) {
        currentUser = user;
        document.getElementById('auth-container').style.display = 'none';
        document.getElementById('teacher-dashboard').style.display = 'flex';
        
        // Load data when user logs in
        loadSections();
        setTimeout(() => {
            loadTimeSets();
            loadStudentList();
            updateSectionFilters();  // Ensure filters are updated
        }, 500);
        
        // Initialize report filters
        setTimeout(() => {
            initializeReportFilters();
        }, 100);
        
    } else {
        currentUser = null;
        document.getElementById('auth-container').style.display = 'flex';
        document.getElementById('teacher-dashboard').style.display = 'none';
    }
});

// ==========================================
// 3. UI NAVIGATION
// ==========================================

function showForm(formId) {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('register-form').style.display = 'none';
    document.getElementById(formId).style.display = 'block';
}

function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll('.app-section').forEach(section => {
        section.classList.remove('active');
        section.style.display = 'none';
    });
    
    // Show selected section
    const section = document.getElementById(sectionId);
    if (section) {
        section.classList.add('active');
        section.style.display = 'block';
    }

    // Manage scanner
    if(sectionId === 'scan-section') {
        startScanner();
        updateActiveTimeDisplay();  // Ensure active time is visible
    } else {
        stopScanner();
    }

    // Load data for specific sections
    if(sectionId === 'manage-section') {
        loadStudentList();
    } else if (sectionId === 'time-sets-section') {
        loadTimeSets();
    } else if (sectionId === 'report-section') {
        initializeReportFilters();
        loadReports();
    }
}

// ==========================================
// 4. PASSWORD & AUTH FUNCTIONS
// ==========================================

function togglePassword(inputId, imgId) {
    const input = document.getElementById(inputId);
    const img = document.getElementById(imgId);
    if (input.type === 'password') {
        input.type = 'text';
        img.src = 'styles/opened-eye.png';
    } else {
        input.type = 'password';
        img.src = 'styles/closed-eye.jpg';
    }
}

function validatePassword(password) {
    if (password.length < 6) {
        return "Password must be at least 6 characters long.";
    }
    return null;
}

const registerForm = document.getElementById('registerFormObj');
if(registerForm) {
    registerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const password = registerForm['password'].value;
        const validationError = validatePassword(password);
        if (validationError) {
            alert(validationError);
            return;
        }
        auth.createUserWithEmailAndPassword(registerForm['email'].value, password)
            .then(() => { alert("Account created!"); registerForm.reset(); })
            .catch(err => alert("Error: " + err.message));
    });
}

const loginForm = document.getElementById('loginFormObj');
if(loginForm) {
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        auth.signInWithEmailAndPassword(loginForm['email'].value, loginForm['password'].value)
            .then(() => { console.log("Login success"); loginForm.reset(); })
            .catch(err => alert("Error: " + err.message));
    });
}

function logout() {
    if(confirm("Logout?")) auth.signOut();
}

function forgotPassword() {
    const email = document.querySelector('#loginFormObj input[name="email"]').value;
    if (!email) {
        alert("Please enter your email address first.");
        return;
    }
    auth.sendPasswordResetEmail(email)
        .then(() => {
            alert("Password reset email sent! Check your inbox.");
        })
        .catch(err => {
            alert("Error: " + err.message);
        });
}

// ==========================================
// 5. SECTION MANAGEMENT
// ==========================================

function addSection() {
    const name = document.getElementById('new-section-name').value.trim();
    const desc = document.getElementById('new-section-desc').value.trim();

    if (!name) return alert("Please enter a section name");
    if (!currentUser) return alert("Please login first");

    db.collection("sections").add({
        teacher_uid: currentUser.uid,
        name: name,
        description: desc,
        created_at: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => {
        alert("Section created!");
        document.getElementById('new-section-name').value = '';
        document.getElementById('new-section-desc').value = '';
        loadSections();
        updateSectionFilters();
        loadStudentList();
    }).catch(err => alert("Error: " + err.message));
}

function loadSections() {
    if (!currentUser) return;

    db.collection("sections")
        .where("teacher_uid", "==", currentUser.uid)
        .orderBy("created_at", "desc")
        .get()
        .then(querySnapshot => {
            sections = [];
            const container = document.getElementById('sections-list');
            
            // Don't render if container doesn't exist (section-mgmt-section removed)
            if (!container) {
                processSectionsData(querySnapshot);
                return;
            }
            
            container.innerHTML = '';

            if (querySnapshot.empty) {
                container.innerHTML = '<p class="text-muted">No sections yet. Create one to get started.</p>';
                return;
            }

            querySnapshot.forEach(doc => {
                const section = { id: doc.id, ...doc.data() };
                sections.push(section);

                const card = document.createElement('div');
                card.className = 'card';
                card.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <strong style="font-size: 16px;">${section.name}</strong>
                            ${section.description ? `<p class="text-muted" style="margin: 5px 0 0 0;">${section.description}</p>` : ''}
                        </div>
                        <button onclick="deleteSection('${doc.id}')" class="btn-danger" style="padding: 8px 12px;">Delete</button>
                    </div>
                `;
                container.appendChild(card);
            });
            
            updateSectionFilters();
        })
        .catch(err => {
            // If orderBy fails, load without ordering
            console.warn("OrderBy failed, loading sections without ordering:", err);
            db.collection("sections")
                .where("teacher_uid", "==", currentUser.uid)
                .get()
                .then(querySnapshot => {
                    sections = [];
                    const container = document.getElementById('sections-list');
                    
                    if (container) {
                        container.innerHTML = '';
                        if (!querySnapshot.empty) {
                            let docs = [];
                            querySnapshot.forEach(doc => docs.push(doc));
                            
                            // Sort by name client-side
                            docs.sort((a, b) => (a.data().name || '').localeCompare(b.data().name || ''));
                            
                            docs.forEach(doc => {
                                const section = { id: doc.id, ...doc.data() };
                                sections.push(section);

                                const card = document.createElement('div');
                                card.className = 'card';
                                card.innerHTML = `
                                    <div style="display: flex; justify-content: space-between; align-items: center;">
                                        <div>
                                            <strong style="font-size: 16px;">${section.name}</strong>
                                            ${section.description ? `<p class="text-muted" style="margin: 5px 0 0 0;">${section.description}</p>` : ''}
                                        </div>
                                        <button onclick="deleteSection('${doc.id}')" class="btn-danger" style="padding: 8px 12px;">Delete</button>
                                    </div>
                                `;
                                container.appendChild(card);
                            });
                        } else {
                            container.innerHTML = '<p class="text-muted">No sections yet. Create one to get started.</p>';
                        }
                    } else {
                        // Just populate sections array if container doesn't exist
                        querySnapshot.forEach(doc => {
                            sections.push({ id: doc.id, ...doc.data() });
                        });
                    }
                    
                    updateSectionFilters();
                })
                .catch(err2 => console.error("Error loading sections:", err2));
        });
}

function processSectionsData(querySnapshot) {
    sections = [];
    if (!querySnapshot.empty) {
        querySnapshot.forEach(doc => {
            sections.push({ id: doc.id, ...doc.data() });
        });
    }
    updateSectionFilters();
}

function deleteSection(sectionId) {
    if(!confirm("Delete this section? Students in this section will not be deleted.")) return;

    db.collection("sections").doc(sectionId).delete()
        .then(() => {
            loadSections();
            updateSectionFilters();
        })
        .catch(err => alert("Error: " + err.message));
}

function updateSectionFilters() {
    // Update section dropdowns across all sections
    const filters = [
        'new-section',
        'student-section-filter',
        'report-section-filter'
    ];

    filters.forEach(filterId => {
        const filter = document.getElementById(filterId);
        if (!filter) return;

        const currentValue = filter.value;
        const isNewSection = filterId === 'new-section';
        filter.innerHTML = isNewSection ? '<option value="">-- Select Section --</option>' : '<option value="">All Sections</option>';

        // Sort sections by name
        const sortedSections = [...sections].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        
        sortedSections.forEach(section => {
            const option = document.createElement('option');
            option.value = section.id;
            option.text = section.name;
            filter.appendChild(option);
        });

        filter.value = currentValue;
    });
}

// ==========================================
// 6. TIME SETS MANAGEMENT
// ==========================================

function addTimeSet() {
    const name = document.getElementById('new-time-set-name').value.trim();
    const start = document.getElementById('new-time-set-start').value;
    const lateThreshold = parseInt(document.getElementById('new-time-set-late').value) || 15;
    const absentThreshold = parseInt(document.getElementById('new-time-set-absent').value) || 45;

    if (!name || !start) return alert("Please fill all fields");
    if (absentThreshold <= lateThreshold) return alert("Absent threshold must be greater than late threshold");
    if (!currentUser) return alert("Please login first");

    db.collection("time_sets").add({
        teacher_uid: currentUser.uid,
        name: name,
        start_time: start,
        late_threshold: lateThreshold,
        absent_threshold: absentThreshold,
        is_active: sections.length === 0,  // First time set is active by default
        created_at: firebase.firestore.FieldValue.serverTimestamp()
    }).then(docRef => {
        alert("Time Set created!");
        document.getElementById('new-time-set-name').value = '';
        document.getElementById('new-time-set-start').value = '';
        document.getElementById('new-time-set-late').value = '15';
        document.getElementById('new-time-set-absent').value = '45';
        loadTimeSets();
        updateActiveTimeDisplay();
    }).catch(err => alert("Error: " + err.message));
}

function loadTimeSets() {
    if (!currentUser) return;

    db.collection("time_sets")
        .where("teacher_uid", "==", currentUser.uid)
        .orderBy("created_at", "desc")
        .get()
        .then(querySnapshot => {
            renderTimeSets(querySnapshot);
        })
        .catch(err => {
            // If orderBy fails (likely due to missing index), load without ordering
            console.warn("OrderBy failed, loading without ordering:", err);
            db.collection("time_sets")
                .where("teacher_uid", "==", currentUser.uid)
                .get()
                .then(querySnapshot => {
                    // Sort client-side
                    let docs = [];
                    querySnapshot.forEach(doc => docs.push(doc));
                    docs.sort((a, b) => (b.data().created_at || 0) - (a.data().created_at || 0));
                    
                    // Create a new QuerySnapshot-like object for rendering
                    const sorted = {
                        empty: docs.length === 0,
                        forEach: function(callback) {
                            docs.forEach(callback);
                        }
                    };
                    renderTimeSets(sorted);
                })
                .catch(err2 => console.error("Error loading time sets:", err2));
        });
}

function renderTimeSets(querySnapshot) {
    timeSets = [];
    const container = document.getElementById('time-sets-list');
    container.innerHTML = '';

    if (querySnapshot.empty) {
        container.innerHTML = '<p class="text-muted">No time sets yet. Create one to get started.</p>';
        return;
    }

    querySnapshot.forEach(doc => {
        const timeSet = { id: doc.id, ...doc.data() };
        timeSets.push(timeSet);

        const card = document.createElement('div');
        card.className = `time-set-card ${timeSet.is_active ? 'active' : ''}`;
        card.innerHTML = `
            <div class="time-set-header">
                <div>
                    <h4 style="margin: 0;">${timeSet.name}</h4>
                    <small class="text-muted">Start: ${timeSet.start_time}</small>
                </div>
                <div>
                    ${timeSet.is_active ? '<span class="live-badge">● ACTIVE</span>' : ''}
                </div>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 15px; padding: 10px; background: #f9f9f9; border-radius: 6px;">
                <div>
                    <small class="text-muted">Late Threshold</small>
                    <div style="font-weight: 600;">${timeSet.late_threshold} min</div>
                </div>
                <div>
                    <small class="text-muted">Absent Threshold</small>
                    <div style="font-weight: 600;">${timeSet.absent_threshold} min</div>
                </div>
            </div>
            <div style="display: flex; gap: 10px;">
                <button onclick="toggleTimeSetActive('${doc.id}', ${!timeSet.is_active})" class="flex-1">
                    ${timeSet.is_active ? '⏸ Deactivate' : '▶ Activate'}
                </button>
                <button onclick="deleteTimeSet('${doc.id}')" class="btn-danger" style="padding: 8px 12px;">Delete</button>
            </div>
        `;
        container.appendChild(card);
    });

    updateActiveTimeDisplay();
    updateTimeSetFilter();
}

function toggleTimeSetActive(timeSetId, setActive) {
    // First, deactivate all time sets for this teacher
    if (setActive) {
        db.collection("time_sets")
            .where("teacher_uid", "==", currentUser.uid)
            .get()
            .then(querySnapshot => {
                querySnapshot.forEach(doc => {
                    db.collection("time_sets").doc(doc.id).update({ is_active: false });
                });
                // Then activate the selected one
                db.collection("time_sets").doc(timeSetId).update({ is_active: true })
                    .then(() => {
                        loadTimeSets();
                        updateActiveTimeDisplay();
                    });
            });
    } else {
        db.collection("time_sets").doc(timeSetId).update({ is_active: false })
            .then(() => {
                loadTimeSets();
                updateActiveTimeDisplay();
            });
    }
}

function deleteTimeSet(timeSetId) {
    if(!confirm("Delete this time set?")) return;

    db.collection("time_sets").doc(timeSetId).delete()
        .then(() => {
            loadTimeSets();
            updateActiveTimeDisplay();
        })
        .catch(err => alert("Error: " + err.message));
}

function updateActiveTimeDisplay() {
    const activeTimeSet = timeSets.find(ts => ts.is_active);
    const activeDisplay = document.getElementById('active-time-display');
    const activeTimesetContent = document.getElementById('active-timeset-content');
    const noTimesetContent = document.getElementById('no-timeset-content');
    const timeSetName = document.getElementById('time-set-name');
    const timeSetInfo = document.getElementById('time-set-info');

    if (activeTimeSet) {
        // Show reading animation when there's an active time set
        timeSetName.innerText = activeTimeSet.name;
        timeSetInfo.innerHTML = `
            Start: ${activeTimeSet.start_time} | 
            Late: ${activeTimeSet.late_threshold}m | 
            Absent: ${activeTimeSet.absent_threshold}m
        `;
        activeDisplay.style.display = 'block';
        activeTimesetContent.style.display = 'block';
        noTimesetContent.style.display = 'none';
    } else {
        // Show sleeping animation when there's no active time set
        activeDisplay.style.display = 'block';
        activeTimesetContent.style.display = 'none';
        noTimesetContent.style.display = 'block';
    }
}

// ==========================================
// 7. STUDENT MANAGEMENT
// ==========================================

function toggleNewSectionInput() {
    const group = document.getElementById('new-section-input-group');
    group.style.display = group.style.display === 'none' ? 'block' : 'none';
    if (group.style.display === 'block') {
        document.getElementById('new-section-name-input').focus();
    }
}

function createAndAssignSection() {
    const sectionName = document.getElementById('new-section-name-input').value.trim();
    if (!sectionName) return alert("Please enter a section name");
    if (!currentUser) return alert("Please login first");

    // Create the section
    db.collection("sections").add({
        teacher_uid: currentUser.uid,
        name: sectionName,
        description: '',
        created_at: firebase.firestore.FieldValue.serverTimestamp()
    }).then(docRef => {
        // Auto-assign the new section to the form
        document.getElementById('new-section').value = docRef.id;
        document.getElementById('new-section-name-input').value = '';
        toggleNewSectionInput();
        
        // Update section filters
        loadSections();
        updateSectionFilters();
        
        alert("Section created and assigned!");
    }).catch(err => alert("Error creating section: " + err.message));
}

function addStudent() {
    const name = document.getElementById('new-name').value.trim();
    const id = document.getElementById('new-id').value.trim();
    const sectionId = document.getElementById('new-section').value;

    if (!name || !id || !sectionId) return alert("Please fill all fields");
    if (!currentUser) return alert("Please login first");

    // Check for duplicate IDs
    db.collection("students").where("student_id", "==", id).get()
    .then((querySnapshot) => {
        if(!querySnapshot.empty) return alert("Student ID already exists!");

        db.collection("students").add({
            teacher_uid: currentUser.uid,
            name: name,
            student_id: id,
            section_id: sectionId,
            created_at: firebase.firestore.FieldValue.serverTimestamp()
        }).then(() => {
            alert("Student Added!");
            
            // Find section name for QR label
            const section = sections.find(s => s.id === sectionId);
            const sectionName = section ? section.name : sectionId;
            generateQRCode(id, name, sectionName);
            
            // Clear inputs
            document.getElementById('new-name').value = '';
            document.getElementById('new-id').value = '';
            document.getElementById('new-section').value = '';
            
            loadStudentList();
        });
    });
}

function generateQRCode(id, name, sectionName) {
    const qr = new QRious({
        element: document.getElementById('qr-code'),
        value: id,
        size: 250,
        level: 'H'
    });
    document.getElementById('qr-display').style.display = 'block';
    document.getElementById('qr-label').innerText = `${name} (${sectionName})`;
}

function loadStudentList() {
    if (!currentUser) return;

    const sectionFilter = document.getElementById('student-section-filter')?.value || '';
    const listContainer = document.getElementById('student-list');
    listContainer.innerHTML = '<p class="text-muted">Loading students...</p>';

    // Also load and render sections management
    renderSectionsManagement();

    let query = db.collection("students").where("teacher_uid", "==", currentUser.uid);
    
    query.orderBy("name").get()
    .then((querySnapshot) => {
        renderStudentList(querySnapshot, sectionFilter);
    })
    .catch(err => {
        // If orderBy fails, load without ordering
        console.warn("OrderBy failed, loading without ordering:", err);
        db.collection("students").where("teacher_uid", "==", currentUser.uid).get()
        .then((querySnapshot) => {
            renderStudentList(querySnapshot, sectionFilter);
        })
        .catch(err2 => {
            listContainer.innerHTML = '<p class="text-muted">Error loading students.</p>';
            console.error("Error loading students:", err2);
        });
    });
}

function renderStudentList(querySnapshot, sectionFilter) {
    const listContainer = document.getElementById('student-list');
    listContainer.innerHTML = '';
    
    if (querySnapshot.empty) {
        listContainer.innerHTML = '<p class="text-muted">No students found.</p>';
        return;
    }

    let students = [];
    querySnapshot.forEach((doc) => {
        students.push({ id: doc.id, ...doc.data() });
    });

    // Sort by name if not already sorted
    students.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    // Filter by section if selected
    if (sectionFilter) {
        students = students.filter(s => s.section_id === sectionFilter);
    }

    if (students.length === 0) {
        listContainer.innerHTML = '<p class="text-muted">No students in selected section.</p>';
        return;
    }

    students.forEach((student) => {
        const section = sections.find(s => s.id === student.section_id);
        const sectionName = section ? section.name : student.section_id;

        const li = document.createElement('li');
        li.className = 'student-list-item';
        li.innerHTML = `
            <div class="student-info">
                <strong>${student.name}</strong>
                <small>ID: ${student.student_id}</small>
                <small>Section: ${sectionName}</small>
            </div>
            <div class="student-actions">
                <button onclick="generateQRCode('${student.student_id}', '${student.name}', '${sectionName}')" style="background: #28a745;">📱</button>
                <button onclick="viewHistory('${student.student_id}', '${student.name}')" style="background: #007bff;">📅</button>
                <button onclick="deleteStudent('${student.id}')" class="btn-danger">🗑️</button>
            </div>
        `;
        listContainer.appendChild(li);
    });
}

function toggleSectionPanel() {
    const panel = document.getElementById('section-panel');
    const toggle = document.getElementById('section-panel-toggle');
    
    if (panel.style.display === 'none') {
        panel.style.display = 'block';
        toggle.innerText = '▼';
    } else {
        panel.style.display = 'none';
        toggle.innerText = '▶';
    }
}

function renderSectionsManagement() {
    if (!currentUser) return;
    
    const container = document.getElementById('sections-management-list');
    if (!container) return;
    
    container.innerHTML = '';

    if (sections.length === 0) {
        container.innerHTML = '<p class="text-muted" style="padding: 10px; text-align: center;">No sections yet.</p>';
        return;
    }

    sections.forEach(section => {
        const sectionCard = document.createElement('div');
        sectionCard.style.cssText = 'background: white; padding: 12px; margin-bottom: 8px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; border: 1px solid #e0e0e0;';
        sectionCard.innerHTML = `
            <div>
                <strong style="display: block;">${section.name}</strong>
                ${section.description ? `<small style="color: #999;">${section.description}</small>` : ''}
            </div>
            <button onclick="confirmDeleteSection('${section.id}', '${section.name}')" class="btn-danger" style="padding: 6px 12px; font-size: 12px;">Delete</button>
        `;
        container.appendChild(sectionCard);
    });
}

function showAddSectionModal() {
    document.getElementById('add-section-modal').style.display = 'block';
    document.getElementById('modal-section-name').focus();
}

function addSectionFromModal() {
    const name = document.getElementById('modal-section-name').value.trim();
    const desc = document.getElementById('modal-section-desc').value.trim();

    if (!name) return alert("Please enter a section name");
    if (!currentUser) return alert("Please login first");

    db.collection("sections").add({
        teacher_uid: currentUser.uid,
        name: name,
        description: desc,
        created_at: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => {
        document.getElementById('modal-section-name').value = '';
        document.getElementById('modal-section-desc').value = '';
        document.getElementById('add-section-modal').style.display = 'none';
        
        loadSections();
        updateSectionFilters();
        renderSectionsManagement();
        
        alert("Section created!");
    }).catch(err => alert("Error: " + err.message));
}

function confirmDeleteSection(sectionId, sectionName) {
    if(confirm(`Delete section "${sectionName}"? Students in this section will not be deleted.`)) {
        db.collection("sections").doc(sectionId).delete()
        .then(() => {
            loadSections();
            updateSectionFilters();
            renderSectionsManagement();
            alert("Section deleted!");
        })
        .catch(err => alert("Error: " + err.message));
    }
}

function deleteStudent(docId) {
    if(!confirm("Delete this student?")) return;

    db.collection("students").doc(docId).delete()
    .then(() => loadStudentList())
    .catch(err => alert("Error: " + err.message));
}

function viewHistory(studentId, studentName) {
    const modal = document.getElementById('student-history-modal');
    const title = document.getElementById('history-title');
    const tableBody = document.getElementById('history-table-body');
    
    modal.style.display = 'block';
    title.innerText = `History: ${studentName}`;
    tableBody.innerHTML = '<tr><td colspan="2" class="text-center">Loading...</td></tr>';

    db.collection("attendance")
        .where("student_id", "==", studentId)
        .get()
        .then((querySnapshot) => {
            tableBody.innerHTML = '';
            if (querySnapshot.empty) {
                tableBody.innerHTML = '<tr><td colspan="2" class="text-center">No records found.</td></tr>';
                return;
            }

            let records = [];
            querySnapshot.forEach(doc => records.push(doc.data()));
            records.sort((a,b) => b.timestamp - a.timestamp);

            records.forEach((data) => {
                const date = data.date_string || "N/A";
                let statusColor = "black";
                if(data.status.includes("Late")) statusColor = "#ff9800";
                else if(data.status.includes("Absent")) statusColor = "#f44336";
                else if(data.status.includes("Present")) statusColor = "#4caf50";

                tableBody.innerHTML += `
                    <tr>
                        <td style="padding:8px;">${date}</td>
                        <td style="padding:8px; color:${statusColor}; font-weight:bold;">${data.status}</td>
                    </tr>`;
            });
        });
}

// ==========================================
// 8. SCANNING & ATTENDANCE LOGIC
// ==========================================

function setStartTime() {
    const timeInput = document.getElementById('class-start-time').value;
    if(timeInput) {
        const now = new Date();
        const [hours, minutes] = timeInput.split(':');
        classStartTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
        console.log("Class start time set to:", classStartTime);
    }
}

function startScanner() {
    if (html5QrcodeScanner) return;
    html5QrcodeScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 });
    html5QrcodeScanner.render(onScanSuccess);
}

function stopScanner() {
    if (html5QrcodeScanner) {
        html5QrcodeScanner.clear().catch(err => console.error("Clear error", err));
        html5QrcodeScanner = null;
    }
}

function onScanSuccess(decodedText, decodedResult) {
    try {
        if (html5QrcodeScanner.getState() === Html5QrcodeScannerState.SCANNING) {
             html5QrcodeScanner.pause();
        }
    } catch (err) { console.warn("Pause skipped"); }

    processAttendance(decodedText);
}

function processAttendance(studentId) {
    const resultBox = document.getElementById('scan-result');
    resultBox.style.display = 'block';
    resultBox.innerText = "Processing ID: " + studentId + "...";
    resultBox.className = "status-msg";

    db.collection("students").where("student_id", "==", studentId).get()
    .then((querySnapshot) => {
        if (querySnapshot.empty) {
            resultBox.innerText = "❌ Student ID not found.";
            resultBox.classList.add("status-absent");
            setTimeout(() => { if(html5QrcodeScanner) html5QrcodeScanner.resume(); }, 2000);
            return;
        }

        const studentData = querySnapshot.docs[0].data();
        const section = sections.find(s => s.id === studentData.section_id);
        const sectionName = section ? section.name : studentData.section_id;

        // Get active time set to determine thresholds
        const activeTimeSet = timeSets.find(ts => ts.is_active);
        
        // Check if there is an active time set
        if (!activeTimeSet) {
            resultBox.innerText = "❌ No Active Time Set. Please activate a time set before scanning.";
            resultBox.classList.add("status-absent");
            setTimeout(() => { if(html5QrcodeScanner) html5QrcodeScanner.resume(); }, 2500);
            return;
        }

        let status = "Present";
        let colorClass = "status-present";

        const now = new Date();
        
        // Parse active time set start time (HH:MM format)
        const [hours, minutes] = activeTimeSet.start_time.split(':');
        const classStartTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parseInt(hours), parseInt(minutes));
        
        const diffMins = Math.floor((now - classStartTime) / 60000);
        
        // Ensure thresholds are converted to numbers (may be stored as strings in Firestore)
        const lateThreshold = parseInt(activeTimeSet.late_threshold) || 15;
        const absentThreshold = parseInt(activeTimeSet.absent_threshold) || 45;
        
        if (diffMins >= absentThreshold) {
            status = "Absent";
            colorClass = "status-absent";
        } else if (diffMins >= lateThreshold) {
            status = "Late";
            colorClass = "status-late";
        }

        db.collection("attendance").add({
            student_id: studentId,
            student_name: studentData.name,
            status: status,
            section_id: studentData.section_id,
            section_name: sectionName,
            time_set_id: activeTimeSet.id,
            time_set_name: activeTimeSet.name,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            date_string: new Date().toLocaleDateString(),
            teacher_uid: currentUser.uid
        }).then(() => {
            resultBox.innerText = `✅ ${studentData.name}: ${status.toUpperCase()}`;
            resultBox.classList.add(colorClass);
            setTimeout(() => { 
                resultBox.style.display = 'none'; 
                if(html5QrcodeScanner) html5QrcodeScanner.resume(); 
            }, 2500);
        });
    }).catch(err => {
        alert("Error: " + err.message);
        if(html5QrcodeScanner) html5QrcodeScanner.resume();
    });
}

// ==========================================
// 9. ATTENDANCE REPORTS - CALENDAR VIEW
// ==========================================

function initializeReportFilters() {
    // Populate month dropdown
    const monthSelect = document.getElementById('report-month-filter');
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    months.forEach((month, index) => {
        const option = document.createElement('option');
        option.value = index + 1;
        option.text = month;
        monthSelect.appendChild(option);
    });
    monthSelect.value = new Date().getMonth() + 1;

    // Populate year dropdown
    const yearSelect = document.getElementById('report-year-filter');
    const currentYear = new Date().getFullYear();
    for (let i = currentYear - 5; i <= currentYear + 1; i++) {
        const option = document.createElement('option');
        option.value = i;
        option.text = i;
        yearSelect.appendChild(option);
    }
    yearSelect.value = currentYear;

    // Populate time sets dropdown
    updateTimeSetFilter();
}

function updateTimeSetFilter() {
    const timesetSelect = document.getElementById('report-timeset-filter');
    timesetSelect.innerHTML = '<option value="">All Time Sets</option>';
    timeSets.forEach(ts => {
        const option = document.createElement('option');
        option.value = ts.id;
        option.text = ts.name;
        timesetSelect.appendChild(option);
    });
}

function loadReports() {
    const sectionFilter = document.getElementById('report-section-filter')?.value || '';
    const timesetFilter = document.getElementById('report-timeset-filter')?.value || '';
    const month = parseInt(document.getElementById('report-month-filter')?.value || new Date().getMonth() + 1);
    const year = parseInt(document.getElementById('report-year-filter')?.value || new Date().getFullYear());
    
    loadCalendarView(year, month, sectionFilter, timesetFilter);
}

function loadCalendarView(year, month, sectionFilter, timesetFilter) {
    if (!currentUser) return;

    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = '';

    // Load students and attendance records
    let studentQuery = db.collection("students").where("teacher_uid", "==", currentUser.uid);
    
    studentQuery.get().then(querySnapshot => {
        const studentMap = {};

        querySnapshot.forEach(doc => {
            const student = doc.data();
            if (!sectionFilter || student.section_id === sectionFilter) {
                studentMap[student.student_id] = { name: student.name, id: student.student_id };
            }
        });

        if (Object.keys(studentMap).length === 0) {
            grid.innerHTML = '<p class="text-muted" style="padding: 20px; text-align: center;">No students in selected section.</p>';
            return;
        }

        // Load all attendance records for the month
        db.collection("attendance")
            .where("teacher_uid", "==", currentUser.uid)
            .get()
            .then(querySnapshot => {
                const attendanceMap = {};
                querySnapshot.forEach(doc => {
                    const record = doc.data();
                    const dateStr = record.date_string;
                    const [m, d, y] = dateStr.split('/').map(x => parseInt(x));
                    if (y === year && m === month) {
                        // Apply time set filter if selected
                        if (timesetFilter && record.time_set_id !== timesetFilter) {
                            return; // Skip this record if it doesn't match the time set filter
                        }
                        
                        if (!attendanceMap[dateStr]) {
                            attendanceMap[dateStr] = {};
                        }
                        attendanceMap[dateStr][record.student_id] = record.status;
                    }
                });

                // Calculate weeks for the month
                const firstDay = new Date(year, month - 1, 1);
                const lastDay = new Date(year, month, 0);
                const weeks = [];
                let currentWeekStart = new Date(firstDay);
                currentWeekStart.setDate(currentWeekStart.getDate() - firstDay.getDay());

                while (currentWeekStart <= lastDay) {
                    const weekEnd = new Date(currentWeekStart);
                    weekEnd.setDate(weekEnd.getDate() + 6);
                    weeks.push({ start: new Date(currentWeekStart), end: new Date(weekEnd) });
                    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
                }

                // Create table structure
                const table = document.createElement('table');
                table.style.cssText = 'width: 100%; border-collapse: collapse; font-size: 16px; font-weight: 500;';

                // Column widths - make weeks equal width
                const nameColumnWidth = 18;
                const remainingWidth = 100 - nameColumnWidth;
                const totalDayColumns = weeks.length * 7;
                const dayColumnWidth = remainingWidth / totalDayColumns;

                const colgroup = document.createElement('colgroup');
                const nameCol = document.createElement('col');
                nameCol.style.width = nameColumnWidth + '%';
                colgroup.appendChild(nameCol);
                
                weeks.forEach(() => {
                    for (let i = 0; i < 7; i++) {
                        const col = document.createElement('col');
                        col.style.width = dayColumnWidth + '%';
                        colgroup.appendChild(col);
                    }
                });
                table.appendChild(colgroup);

                // Header with weeks and day labels
                const thead = document.createElement('thead');
                
                // Week labels row
                const weekRow = document.createElement('tr');
                const emptyHeader = document.createElement('th');
                emptyHeader.style.cssText = 'border: 2px solid #ddd; padding: 18px 10px; text-align: center; background: #f5f5f5;';
                weekRow.appendChild(emptyHeader);

                const colors = ['#9999cc', '#33aa66', '#ffcc66', '#cc6666', '#6699cc'];
                weeks.forEach((week, weekIndex) => {
                    const weekHeader = document.createElement('th');
                    weekHeader.colSpan = 7;
                    weekHeader.style.cssText = `border: 2px solid #ddd; padding: 18px 10px; text-align: center; background: ${colors[weekIndex] || '#999'}; color: white; font-weight: bold; font-size: 18px;`;
                    weekHeader.innerText = `Week ${weekIndex + 1}`;
                    weekRow.appendChild(weekHeader);
                });
                thead.appendChild(weekRow);

                // Day labels row with dates
                const dayRow = document.createElement('tr');
                const dayHeader = document.createElement('th');
                dayHeader.style.cssText = 'border: 2px solid #0a0a0a; padding: 18px 10px; text-align: center; background: #f5f5f5; font-weight: bold; font-size: 16px; color: black;';
                dayHeader.innerText = 'Student Name';
                dayRow.appendChild(dayHeader);

                const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                weeks.forEach(week => {
                    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
                        const dayDate = new Date(week.start);
                        dayDate.setDate(dayDate.getDate() + dayIndex);
                        const dateNum = dayDate.getDate();
                        const dayName = dayNames[dayDate.getDay()];
                        
                        const dayCell = document.createElement('th');
                        dayCell.style.cssText = 'border: 2px solid #ddd; padding: 18px 10px; text-align: center; background: #f5f5f5; font-weight: bold; font-size: 16px;';
                        dayCell.innerText = `${dayName}\n${dateNum}`;
                        dayCell.innerHTML = `<div style="font-size: 20px; font-weight: bold; margin-bottom: 4px; color: black;">${dayName}</div><div style="font-size: 18px; color: black;">${dateNum}</div>`;
                        dayRow.appendChild(dayCell);
                    }
                });
                thead.appendChild(dayRow);
                table.appendChild(thead);

                // Student rows
                const tbody = document.createElement('tbody');
                const sortedStudents = Object.keys(studentMap).sort((a, b) => 
                    studentMap[a].name.localeCompare(studentMap[b].name)
                );

                sortedStudents.forEach(studentId => {
                    const student = studentMap[studentId];
                    const row = document.createElement('tr');

                    const nameCell = document.createElement('td');
                    nameCell.style.cssText = 'border: 2px solid #ddd; padding: 18px 10px; font-weight: 700; white-space: normal; word-break: break-word; background: #f9f9f9; font-size: 16px; vertical-align: middle; color: black;';
                    nameCell.innerHTML = `<div><strong>${student.name}</strong></div><div style="font-size: 14px; color: #666; margin-top: 4px;">ID: ${studentId}</div>`;
                    row.appendChild(nameCell);

                    weeks.forEach(week => {
                        for (let i = 0; i < 7; i++) {
                            const dayDate = new Date(week.start);
                            dayDate.setDate(dayDate.getDate() + i);
                            
                            const dateStr = `${dayDate.getMonth() + 1}/${dayDate.getDate()}/${dayDate.getFullYear()}`;
                            const cell = document.createElement('td');
                            cell.style.cssText = 'border: 2px solid #ddd; padding: 18px 10px; text-align: center; font-weight: bold; font-size: 28px; vertical-align: middle; min-height: 60px;';
                            
                            const status = attendanceMap[dateStr]?.[studentId];
                            if (status === 'Present') {
                                cell.innerText = 'P';
                                cell.style.backgroundColor = '#4caf50';
                                cell.style.color = 'white';
                            } else if (status === 'Late') {
                                cell.innerText = 'L';
                                cell.style.backgroundColor = '#ffb74d';
                                cell.style.color = 'white';
                            } else if (status === 'Absent') {
                                cell.innerText = 'A';
                                cell.style.backgroundColor = '#f44336';
                                cell.style.color = 'white';
                            } else {
                                cell.innerText = '-';
                                cell.style.backgroundColor = '#f5f5f5';
                                cell.style.color = '#999';
                            }
                            
                            row.appendChild(cell);
                        }
                    });

                    tbody.appendChild(row);
                });
                table.appendChild(tbody);

                grid.innerHTML = '';
                grid.appendChild(table);
            });
    });
}



// ==========================================
// 10. EXPORT FUNCTIONALITY
// ==========================================

function downloadCSV() {
    const sectionFilter = document.getElementById('report-section-filter')?.value || '';
    const timesetFilter = document.getElementById('report-timeset-filter')?.value || '';
    const month = parseInt(document.getElementById('report-month-filter')?.value || new Date().getMonth() + 1);
    const year = parseInt(document.getElementById('report-year-filter')?.value || new Date().getFullYear());

    if (!currentUser) return alert("Please login first");

    let records = [];

    db.collection("attendance")
        .where("teacher_uid", "==", currentUser.uid)
        .get()
        .then((querySnapshot) => {
            querySnapshot.forEach(doc => {
                const record = doc.data();
                const dateStr = record.date_string;
                const [m, d, y] = dateStr.split('/').map(x => parseInt(x));
                
                if (y === year && m === month) {
                    // Apply section filter
                    if (sectionFilter && record.section_id !== sectionFilter) {
                        return;
                    }
                    // Apply time set filter
                    if (timesetFilter && record.time_set_id !== timesetFilter) {
                        return;
                    }
                    records.push(record);
                }
            });

            if (records.length === 0) {
                return alert("No records to download!");
            }

            records.sort((a, b) => {
                const dateA = a.date_string ? new Date(a.date_string).getTime() : 0;
                const dateB = b.date_string ? new Date(b.date_string).getTime() : 0;
                if (dateB !== dateA) return dateB - dateA;
                return (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0);
            });

            let csvContent = "data:text/csv;charset=utf-8,Date,Time,Student Name,Student ID,Section,Status\n";

            records.forEach(record => {
                let timeStr = "---";
                if (record.timestamp) {
                    try {
                        timeStr = record.timestamp.toDate().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
                    } catch (e) {
                        timeStr = "---";
                    }
                }
                const row = `"${record.date_string}","${timeStr}","${record.student_name}","${record.student_id}","${record.section_name || record.section_id}","${record.status}"`;
                csvContent += row + "\n";
            });

            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `Attendance_${month}-${year}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        })
        .catch(err => alert("Error: " + err.message));
}

// ==========================================
// 11. DARK MODE
// ==========================================

function toggleDarkMode() {
    const button = document.querySelector('.dark-mode-toggle');
    const icon = document.querySelector('.mode-icon');
    const text = document.querySelector('.mode-text');
    
    // Add animation class
    button.classList.add('transitioning');
    
    // Toggle dark mode
    document.body.classList.toggle('dark-mode');
    localStorage.setItem('darkMode', document.body.classList.contains('dark-mode'));
    
    // Update icon and text
    if (document.body.classList.contains('dark-mode')) {
        setTimeout(() => {
            icon.textContent = '☀️';
            text.textContent = 'Light';
        }, 400);
    } else {
        setTimeout(() => {
            icon.textContent = '🌙';
            text.textContent = 'Dark';
        }, 400);
    }
    
    // Remove animation class after completion
    setTimeout(() => {
        button.classList.remove('transitioning');
    }, 800);
}

// Load dark mode preference
if (localStorage.getItem('darkMode') === 'true') {
    document.body.classList.add('dark-mode');
    const icon = document.querySelector('.mode-icon');
    const text = document.querySelector('.mode-text');
    if (icon) icon.textContent = '☀️';
    if (text) text.textContent = 'Light';
}