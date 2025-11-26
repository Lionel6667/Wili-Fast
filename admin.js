// ================================
// CONFIGURATION FIREBASE
// ================================

// Configuration Firebase (remplacer par votre configuration)
const firebaseConfig = {
    apiKey: "AIzaSyB3PpRuU9-X24JS4mDzm_ZQ7UMOfSefGTw",
    authDomain: "wili-fast.firebaseapp.com",
    databaseURL: "https://wili-fast-default-rtdb.firebaseio.com",
    projectId: "wili-fast",
    storageBucket: "wili-fast.firebasestorage.app",
    messagingSenderId: "964379814725",
    appId: "1:964379814725:web:772a8c72ef180db219ec2c"
};

// Initialiser Firebase
firebase.initializeApp(firebaseConfig);
const database = firebase.database();

// ================================
// VARIABLES GLOBALES
// ================================

// Coordonnées du centre du village
const VILLAGE_CENTER = {
    lat: 19.653623,
    lng: -72.050708
};

const VILLAGE_RADIUS = 500; // mètres

// Variables de l'application admin
let map = null;
let allHousesData = [];
let filteredHousesData = [];
let houseMarkers = [];
let currentUser = null;

// Références DOM
const loginScreen = document.getElementById('loginScreen');
const mainInterface = document.getElementById('mainInterface');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const refreshBtn = document.getElementById('refreshBtn');

// Éléments statistiques
const totalHousesSpan = document.getElementById('totalHouses');
const totalPersonsSpan = document.getElementById('totalPersons');
const yesBar = document.getElementById('yesBar');
const maybeBar = document.getElementById('maybeBar');
const noBar = document.getElementById('noBar');
const yesPercent = document.getElementById('yesPercent');
const maybePercent = document.getElementById('maybePercent');
const noPercent = document.getElementById('noPercent');

// Éléments de filtres
const agentFilter = document.getElementById('agentFilter');
const interestFilter = document.getElementById('interestFilter');
const applyFiltersBtn = document.getElementById('applyFilters');
const clearFiltersBtn = document.getElementById('clearFilters');

// Éléments d'export
const exportJSONBtn = document.getElementById('exportJSON');
const exportCSVBtn = document.getElementById('exportCSV');

// Autres éléments
const agentsListDiv = document.getElementById('agentsList');
const houseInfo = document.getElementById('houseInfo');
const houseDetails = document.getElementById('houseDetails');
const closeInfoBtn = document.getElementById('closeInfo');

// Éléments de gestion des utilisateurs
const showRegistrationsBtn = document.getElementById('showRegistrations');
const showActiveUsersBtn = document.getElementById('showActiveUsers');
const usersListDiv = document.getElementById('usersList');

// Éléments des paramètres admin
const changePasswordForm = document.getElementById('changePasswordForm');

// ================================
// INITIALISATION DE L'APPLICATION
// ================================

document.addEventListener('DOMContentLoaded', function() {
    console.log('🔧 Interface admin initialisée');
    
    // Vérifier si l'utilisateur est déjà connecté
    checkExistingLogin();
    
    // Configurer les écouteurs d'événements
    setupEventListeners();
});

// ================================
// GESTION DE LA CONNEXION ADMIN
// ================================

function checkExistingLogin() {
    const savedUser = localStorage.getItem('surveyAdmin');
    if (savedUser === 'admin') {
        currentUser = 'admin';
        showMainInterface();
    }
}

function setupEventListeners() {
    // Formulaire de connexion
    loginForm.addEventListener('submit', handleLogin);
    
    // Boutons de navigation
    logoutBtn.addEventListener('click', handleLogout);
    refreshBtn.addEventListener('click', refreshData);
    
    // Filtres
    applyFiltersBtn.addEventListener('click', applyFilters);
    clearFiltersBtn.addEventListener('click', clearFilters);
    
    // Export
    exportJSONBtn.addEventListener('click', () => exportData('json'));
    exportCSVBtn.addEventListener('click', () => exportData('csv'));
    
    // Info panel
    closeInfoBtn.addEventListener('click', closeHouseInfo);
    
    // Gestion des utilisateurs
    showRegistrationsBtn.addEventListener('click', () => showUsers('pending'));
    showActiveUsersBtn.addEventListener('click', () => showUsers('approved'));
    
    // Paramètres admin
    changePasswordForm.addEventListener('submit', handlePasswordChange);
}

function handleLogin(e) {
    e.preventDefault();
    
    const password = document.getElementById('password').value.trim();
    
    if (!password) {
        showError('Veuillez saisir le mot de passe');
        return;
    }
    
    // Vérifier d'abord s'il y a un mot de passe personnalisé dans Firebase
    database.ref('adminSettings/password').once('value')
        .then((snapshot) => {
            const customPassword = snapshot.val();
            const validPassword = customPassword || 'wilifast1234';
            
            if (password === validPassword) {
                currentUser = 'admin';
                localStorage.setItem('surveyAdmin', 'admin');
                showMainInterface();
            } else {
                showError('Mot de passe incorrect');
            }
        })
        .catch((error) => {
            console.error('Erreur de vérification du mot de passe:', error);
            // Fallback au mot de passe par défaut
            if (password === 'wilifast1234') {
                currentUser = 'admin';
                localStorage.setItem('surveyAdmin', 'admin');
                showMainInterface();
            } else {
                showError('Mot de passe incorrect');
            }
        });
}

function handleLogout() {
    localStorage.removeItem('surveyAdmin');
    currentUser = null;
    
    // Afficher l'écran de connexion
    mainInterface.style.display = 'none';
    loginScreen.style.display = 'flex';
    
    // Réinitialiser le formulaire
    loginForm.reset();
    hideError();
}

function showError(message) {
    loginError.textContent = message;
    loginError.style.display = 'block';
}

function hideError() {
    loginError.style.display = 'none';
}

function showMainInterface() {
    loginScreen.style.display = 'none';
    mainInterface.style.display = 'flex';
    
    // Initialiser la carte et charger les données
    setTimeout(() => {
        initializeMap();
        loadAllHouses();
        showUsers('pending'); // Afficher les demandes en attente par défaut
    }, 100);
}

function refreshData() {
    console.log('🔄 Actualisation des données...');
    loadAllHouses();
}

// ================================
// GESTION DE LA CARTE ADMIN
// ================================

function initializeMap() {
    // Créer la carte centrée sur le village
    map = L.map('map').setView([VILLAGE_CENTER.lat, VILLAGE_CENTER.lng], 16);
    
    // Ajouter les tuiles satellite comme couche principale
    const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '© Esri, Maxar, Earthstar Geographics, and the GIS User Community'
    });
    
    // Ajouter les tuiles de rue comme couche alternative
    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    });
    
    // Ajouter la couche satellite par défaut
    satelliteLayer.addTo(map);
    
    // Ajouter un contrôleur de couches pour changer entre satellite et rue
    const baseMaps = {
        "Vue Satellite": satelliteLayer,
        "Vue Rue": streetLayer
    };
    L.control.layers(baseMaps).addTo(map);
    
    // Ajouter le cercle de délimitation du village (sans marqueur central)
    L.circle([VILLAGE_CENTER.lat, VILLAGE_CENTER.lng], {
        color: 'red',
        fillColor: 'rgba(255, 0, 0, 0.1)',
        fillOpacity: 0.2,
        radius: VILLAGE_RADIUS,
        weight: 2
    }).addTo(map);
}

// ================================
// GESTION DES DONNÉES
// ================================

function loadAllHouses() {
    console.log('📊 Chargement de toutes les maisons...');
    
    // Écouter toutes les maisons dans Firebase
    database.ref('maisons').on('value', (snapshot) => {
        allHousesData = [];
        
        snapshot.forEach((childSnapshot) => {
            const house = {
                id: childSnapshot.key,
                ...childSnapshot.val()
            };
            allHousesData.push(house);
        });
        
        console.log(`📈 ${allHousesData.length} maisons chargées`);
        
        // Mettre à jour l'interface
        filteredHousesData = [...allHousesData];
        updateInterface();
    });
}

function updateInterface() {
    // Mettre à jour toutes les sections de l'interface
    updateStatistics();
    updateMap();
    updateAgentsList();
    updateFilters();
}

// ================================
// GESTION DES STATISTIQUES
// ================================

function updateStatistics() {
    const data = filteredHousesData;
    const totalHouses = data.length;
    const totalPersons = data.reduce((sum, house) => sum + house.nb_personnes, 0);
    
    // Calcul des pourcentages d'intérêt
    const interestCounts = {
        'Oui': 0,
        'Peut-être': 0,
        'Non': 0
    };
    
    data.forEach(house => {
        if (interestCounts.hasOwnProperty(house.interet)) {
            interestCounts[house.interet]++;
        }
    });
    
    // Mettre à jour l'affichage
    totalHousesSpan.textContent = totalHouses;
    totalPersonsSpan.textContent = totalPersons;
    
    // Calcul des pourcentages
    const yesPercentage = totalHouses > 0 ? (interestCounts['Oui'] / totalHouses * 100) : 0;
    const maybePercentage = totalHouses > 0 ? (interestCounts['Peut-être'] / totalHouses * 100) : 0;
    const noPercentage = totalHouses > 0 ? (interestCounts['Non'] / totalHouses * 100) : 0;
    
    // Mettre à jour les barres de progression
    yesBar.style.width = `${yesPercentage}%`;
    maybeBar.style.width = `${maybePercentage}%`;
    noBar.style.width = `${noPercentage}%`;
    
    // Mettre à jour les pourcentages
    yesPercent.textContent = `${Math.round(yesPercentage)}%`;
    maybePercent.textContent = `${Math.round(maybePercentage)}%`;
    noPercent.textContent = `${Math.round(noPercentage)}%`;
}

// ================================
// GESTION DE LA CARTE
// ================================

function updateMap() {
    // Nettoyer les marqueurs existants
    clearAllMarkers();
    
    // Ajouter les marqueurs pour chaque maison filtrée
    filteredHousesData.forEach(house => {
        addHouseMarker(house);
    });
}

function clearAllMarkers() {
    houseMarkers.forEach(marker => {
        map.removeLayer(marker);
    });
    houseMarkers = [];
}

function addHouseMarker(house) {
    if (!map) return;
    
    // Choisir la couleur selon l'intérêt
    let markerColor = 'blue';
    if (house.interet === 'Oui') markerColor = 'green';
    else if (house.interet === 'Non') markerColor = 'red';
    else if (house.interet === 'Peut-être') markerColor = 'orange';
    
    // Créer le marqueur
    const marker = L.marker([house.lat, house.lng], {
        icon: L.icon({
            iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-${markerColor}.png`,
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34]
        })
    }).addTo(map);
    
    // Ajouter un gestionnaire de clic pour afficher les détails
    marker.on('click', () => {
        showHouseDetails(house);
    });
    
    // Contenu du popup
    const popupContent = `
        <div class="custom-popup">
            <h4>🏠 Maison #${house.id.substr(-4)}</h4>
            <p><strong>📍 Adresse:</strong> ${house.adresse || 'Non renseignée'}</p>
            <p><strong>👤 Titulaire:</strong> ${house.titulaire || 'Non renseigné'}</p>
            <p><strong>📱 Téléphone:</strong> ${house.telephone1 || 'Non renseigné'}</p>
            <p><strong>👥 Personnes:</strong> ${house.nb_personnes}</p>
            <p><strong>📊 Intérêt:</strong> <span class="popup-interest ${house.interet.toLowerCase().replace('ê', 'e')}">${house.interet}</span></p>
            <p><strong>🕐 Agent:</strong> ${house.agent}</p>
            <p><strong>📅 Date:</strong> ${house.date_readable}</p>
            <p><em>Cliquez pour plus de détails</em></p>
        </div>
    `;
    
    marker.bindPopup(popupContent);
    
    // Ajouter à la liste des marqueurs
    houseMarkers.push(marker);
}

function showHouseDetails(house) {
    const detailsHTML = `
        <p><strong>🆔 ID:</strong> ${house.id}</p>
        <p><strong>📍 Adresse:</strong> ${house.adresse || 'Non renseignée'}</p>
        <p><strong>👤 Titulaire:</strong> ${house.titulaire || 'Non renseigné'}</p>
        <p><strong>📱 Téléphone 1:</strong> ${house.telephone1 || 'Non renseigné'}</p>
        ${house.telephone2 ? `<p><strong>📱 Téléphone 2:</strong> ${house.telephone2}</p>` : ''}
        <p><strong>🕐 Agent:</strong> ${house.agent}</p>
        <p><strong>👥 Personnes:</strong> ${house.nb_personnes}</p>
        <p><strong>📊 Intérêt:</strong> <span class="text-${getInterestClass(house.interet)}">${house.interet}</span></p>
        <p><strong>📍 Position:</strong> ${house.lat.toFixed(6)}, ${house.lng.toFixed(6)}</p>
        <p><strong>📅 Date:</strong> ${house.date_readable}</p>
        ${house.commentaire ? `<p><strong>💬 Commentaire:</strong> ${house.commentaire}</p>` : '<p><em>Aucun commentaire</em></p>'}
    `;
    
    houseDetails.innerHTML = detailsHTML;
    houseInfo.style.display = 'block';
}

function closeHouseInfo() {
    houseInfo.style.display = 'none';
}

function getInterestClass(interest) {
    switch (interest) {
        case 'Oui': return 'success';
        case 'Non': return 'danger';
        case 'Peut-être': return 'warning';
        default: return '';
    }
}

// ================================
// GESTION DES FILTRES
// ================================

function updateFilters() {
    // Mettre à jour la liste des agents
    const agents = [...new Set(allHousesData.map(house => house.agent))].sort();
    
    // Vider et remplir le select des agents
    agentFilter.innerHTML = '<option value="">Tous les enquêteurs</option>';
    agents.forEach(agent => {
        const option = document.createElement('option');
        option.value = agent;
        option.textContent = agent;
        agentFilter.appendChild(option);
    });
}

function applyFilters() {
    const selectedAgent = agentFilter.value;
    const selectedInterest = interestFilter.value;
    
    // Filtrer les données
    filteredHousesData = allHousesData.filter(house => {
        const matchAgent = !selectedAgent || house.agent === selectedAgent;
        const matchInterest = !selectedInterest || house.interet === selectedInterest;
        return matchAgent && matchInterest;
    });
    
    console.log(`🔍 Filtres appliqués: ${filteredHousesData.length}/${allHousesData.length} maisons`);
    
    // Mettre à jour l'affichage
    updateStatistics();
    updateMap();
}

function clearFilters() {
    // Réinitialiser les filtres
    agentFilter.value = '';
    interestFilter.value = '';
    
    // Réafficher toutes les données
    filteredHousesData = [...allHousesData];
    
    console.log('🔍 Filtres supprimés');
    
    // Mettre à jour l'affichage
    updateStatistics();
    updateMap();
}

// ================================
// GESTION DES AGENTS
// ================================

function updateAgentsList() {
    const agents = {};
    
    // Compter les maisons par agent
    allHousesData.forEach(house => {
        if (!agents[house.agent]) {
            agents[house.agent] = 0;
        }
        agents[house.agent]++;
    });
    
    // Générer le HTML de la liste
    const agentsHTML = Object.entries(agents)
        .sort(([,a], [,b]) => b - a) // Trier par nombre de maisons (décroissant)
        .map(([agent, count]) => `
            <div class="agent-item">
                <span class="agent-name">${agent}</span>
                <span class="agent-count">${count}</span>
            </div>
        `).join('');
    
    agentsListDiv.innerHTML = agentsHTML || '<p><em>Aucun enquêteur</em></p>';
}

// ================================
// EXPORT DES DONNÉES
// ================================

function exportData(format) {
    const data = filteredHousesData;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    if (format === 'json') {
        exportJSON(data, `sondage-village-${timestamp}.json`);
    } else if (format === 'csv') {
        exportCSV(data, `sondage-village-${timestamp}.csv`);
    }
}

function exportJSON(data, filename) {
    // Préparer les données pour l'export
    const exportData = {
        export_date: new Date().toISOString(),
        total_houses: data.length,
        total_persons: data.reduce((sum, house) => sum + house.nb_personnes, 0),
        village_center: VILLAGE_CENTER,
        village_radius: VILLAGE_RADIUS,
        houses: data
    };
    
    // Créer et télécharger le fichier
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    downloadFile(blob, filename);
    
    console.log(`📥 Export JSON: ${filename}`);
}

function exportCSV(data, filename) {
    // En-têtes CSV
    const headers = [
        'ID',
        'Agent',
        'Adresse',
        'Titulaire',
        'Telephone_1',
        'Telephone_2',
        'Latitude',
        'Longitude', 
        'Nb_Personnes',
        'Interet',
        'Commentaire',
        'Date_Readable',
        'Timestamp'
    ];
    
    // Convertir les données en format CSV
    const csvContent = [
        headers.join(','),
        ...data.map(house => [
            house.id,
            `"${house.agent}"`,
            `"${(house.adresse || '').replace(/"/g, '""')}"`,
            `"${(house.titulaire || '').replace(/"/g, '""')}"`,
            `"${house.telephone1 || ''}"`,
            `"${house.telephone2 || ''}"`,
            house.lat,
            house.lng,
            house.nb_personnes,
            `"${house.interet}"`,
            `"${(house.commentaire || '').replace(/"/g, '""')}"`,
            `"${house.date_readable}"`,
            house.timestamp
        ].join(','))
    ].join('\n');
    
    // Créer et télécharger le fichier
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    downloadFile(blob, filename);
    
    console.log(`📥 Export CSV: ${filename}`);
}

function downloadFile(blob, filename) {
    // Créer un lien de téléchargement temporaire
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Nettoyer l'URL
    URL.revokeObjectURL(url);
}

// ================================
// GESTION DES ERREURS GLOBALES
// ================================

window.addEventListener('error', function(e) {
    console.error('Erreur de l\'application admin:', e.error);
});

// ================================
// UTILITAIRES
// ================================

function calculateDistance(lat1, lon1, lat2, lon2) {
    // Utilise la formule de haversine pour calculer la distance entre deux points
    const R = 6371e3; // Rayon de la Terre en mètres
    const φ1 = lat1 * Math.PI/180;
    const φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1) * Math.PI/180;
    const Δλ = (lon1-lon2) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    const d = R * c;
    return d;
}

// ================================
// GESTION DES UTILISATEURS
// ================================

function showUsers(status) {
    // Mettre à jour les boutons actifs
    if (status === 'pending') {
        showRegistrationsBtn.classList.remove('btn-secondary');
        showRegistrationsBtn.classList.add('btn-primary');
        showActiveUsersBtn.classList.remove('btn-primary');
        showActiveUsersBtn.classList.add('btn-secondary');
    } else {
        showActiveUsersBtn.classList.remove('btn-secondary');
        showActiveUsersBtn.classList.add('btn-primary');
        showRegistrationsBtn.classList.remove('btn-primary');
        showRegistrationsBtn.classList.add('btn-secondary');
    }
    
    // Charger les utilisateurs avec le statut demandé
    database.ref('users').orderByChild('status').equalTo(status)
        .once('value')
        .then((snapshot) => {
            const users = [];
            snapshot.forEach((childSnapshot) => {
                users.push({
                    id: childSnapshot.key,
                    ...childSnapshot.val()
                });
            });
            
            displayUsers(users, status);
        })
        .catch((error) => {
            console.error('Erreur lors du chargement des utilisateurs:', error);
        });
}

function displayUsers(users, status) {
    if (users.length === 0) {
        usersListDiv.innerHTML = status === 'pending' 
            ? '<p><em>Aucune demande d\'inscription en attente</em></p>'
            : '<p><em>Aucun enquêteur actif</em></p>';
        return;
    }
    
    const usersHTML = users.map(user => {
        const statusClass = user.status;
        const statusLabel = {
            'pending': '⏳ En attente',
            'approved': '✅ Approuvé',
            'rejected': '❌ Refusé'
        }[user.status];
        
        return `
            <div class="user-card ${statusClass}">
                <div class="user-info">
                    <h4>${user.name}</h4>
                    <p><strong>📱 Téléphone:</strong> ${user.phone}</p>
                    <p><strong>📅 Demande:</strong> ${user.requestDateReadable}</p>
                    <p><strong>📄 Statut:</strong> ${statusLabel}</p>
                </div>
                <div class="user-actions">
                    ${user.status === 'pending' ? `
                        <button class="btn btn-approve" onclick="approveUser('${user.id}', '${user.name}')">✅ Approuver</button>
                        <button class="btn btn-reject" onclick="rejectUser('${user.id}')">❌ Refuser</button>
                    ` : user.status === 'approved' ? `
                        <button class="btn btn-revoke" onclick="revokeUser('${user.id}')">🚫 Révoquer</button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
    
    usersListDiv.innerHTML = usersHTML;
}

function approveUser(userId, userName) {
    if (confirm(`Approuver l'inscription de ${userName} ?`)) {
        database.ref(`users/${userId}`).update({
            status: 'approved',
            approvedDate: Date.now(),
            approvedDateReadable: new Date().toLocaleString('fr-FR')
        })
        .then(() => {
            console.log(`✅ Utilisateur ${userName} approuvé`);
            showUsers('pending'); // Rafraîchir la liste
        })
        .catch((error) => {
            console.error('Erreur lors de l\'approbation:', error);
            alert('Erreur lors de l\'approbation');
        });
    }
}

function rejectUser(userId) {
    if (confirm('Refuser cette demande d\'inscription ?')) {
        database.ref(`users/${userId}`).update({
            status: 'rejected',
            rejectedDate: Date.now(),
            rejectedDateReadable: new Date().toLocaleString('fr-FR')
        })
        .then(() => {
            console.log('❌ Demande refusée');
            showUsers('pending'); // Rafraîchir la liste
        })
        .catch((error) => {
            console.error('Erreur lors du refus:', error);
            alert('Erreur lors du refus');
        });
    }
}

function revokeUser(userId) {
    if (confirm('Révoquer l\'accès de cet enquêteur ?')) {
        database.ref(`users/${userId}`).update({
            status: 'rejected',
            revokedDate: Date.now(),
            revokedDateReadable: new Date().toLocaleString('fr-FR')
        })
        .then(() => {
            console.log('🚫 Accès révoqué');
            showUsers('approved'); // Rafraîchir la liste
        })
        .catch((error) => {
            console.error('Erreur lors de la révocation:', error);
            alert('Erreur lors de la révocation');
        });
    }
}

// ================================
// GESTION DES PARAMÈTRES ADMIN
// ================================

function handlePasswordChange(e) {
    e.preventDefault();
    
    const newPassword = document.getElementById('newAdminPassword').value.trim();
    
    if (!newPassword) {
        alert('Veuillez saisir un nouveau mot de passe');
        return;
    }
    
    if (newPassword.length < 6) {
        alert('Le mot de passe doit contenir au moins 6 caractères');
        return;
    }
    
    if (confirm(`Changer le mot de passe admin pour: ${newPassword} ?`)) {
        database.ref('adminSettings').set({
            password: newPassword,
            changedDate: Date.now(),
            changedDateReadable: new Date().toLocaleString('fr-FR')
        })
        .then(() => {
            alert('✅ Mot de passe admin changé avec succès !');
            changePasswordForm.reset();
        })
        .catch((error) => {
            console.error('Erreur lors du changement de mot de passe:', error);
            alert('❌ Erreur lors du changement de mot de passe');
        });
    }
}