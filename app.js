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

// Variables de l'application
let map = null;
let currentUser = null;
let currentPosition = null;
let userMarker = null;
let houseMarkers = [];
let watchId = null;

// Références DOM
const loginScreen = document.getElementById('loginScreen');
const mainInterface = document.getElementById('mainInterface');
const loginTab = document.getElementById('loginTab');
const registerTab = document.getElementById('registerTab');
const loginFormDiv = document.getElementById('loginForm');
const registerFormDiv = document.getElementById('registerForm');
const loginSubmitForm = document.getElementById('loginSubmit');
const registerSubmitForm = document.getElementById('registerSubmit');
const loginError = document.getElementById('loginError');
const pendingMessage = document.getElementById('pendingMessage');
const houseForm = document.getElementById('houseForm');
const logoutBtn = document.getElementById('logoutBtn');
const currentUserSpan = document.getElementById('currentUser');
const currentLocationSpan = document.getElementById('currentLocation');
const houseCountSpan = document.getElementById('houseCount');
const personCountSpan = document.getElementById('personCount');

// ================================
// INITIALISATION DE L'APPLICATION
// ================================

document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Application de sondage initialisée');
    
    // Vérifier si l'utilisateur est déjà connecté
    checkExistingLogin();
    
    // Configurer les écouteurs d'événements
    setupEventListeners();
});

// ================================
// GESTION DES ONGLETS
// ================================

function switchTab(tab) {
    if (tab === 'login') {
        loginTab.classList.add('active');
        registerTab.classList.remove('active');
        loginFormDiv.classList.add('active');
        registerFormDiv.classList.remove('active');
    } else {
        registerTab.classList.add('active');
        loginTab.classList.remove('active');
        registerFormDiv.classList.add('active');
        loginFormDiv.classList.remove('active');
    }
    hideError();
}

// ================================
// GESTION DE LA CONNEXION
// ================================

function checkExistingLogin() {
    const savedUser = localStorage.getItem('surveyUser');
    const savedPassword = localStorage.getItem('surveyPassword');
    
    if (savedUser && savedPassword) {
        // Vérifier que l'utilisateur existe toujours dans Firebase et est approuvé
        database.ref('users').orderByChild('password').equalTo(savedPassword)
            .once('value')
            .then((snapshot) => {
                let userFound = false;
                snapshot.forEach((childSnapshot) => {
                    const userData = childSnapshot.val();
                    if (userData.status === 'approved') {
                        currentUser = userData.name;
                        userFound = true;
                        showMainInterface();
                    }
                });
                
                if (!userFound) {
                    // L'utilisateur n'existe plus ou n'est plus approuvé
                    localStorage.removeItem('surveyUser');
                    localStorage.removeItem('surveyPassword');
                    showError('Votre accès a été révoqué. Veuillez contacter l\'administrateur.');
                }
            })
            .catch((error) => {
                console.error('Erreur de vérification:', error);
                showError('Impossible de vérifier votre authentification. Vérifiez votre connexion.');
            });
    }
}

function setupEventListeners() {
    // Onglets de connexion/inscription
    loginTab.addEventListener('click', () => switchTab('login'));
    registerTab.addEventListener('click', () => switchTab('register'));
    
    // Formulaires
    loginSubmitForm.addEventListener('submit', handleLogin);
    registerSubmitForm.addEventListener('submit', handleRegistration);
    
    // Bouton de déconnexion
    logoutBtn.addEventListener('click', handleLogout);
    
    // Formulaire d'enregistrement de maison
    houseForm.addEventListener('submit', handleHouseSubmit);
    
    // Formatage automatique des numéros de téléphone
    document.getElementById('telephone1').addEventListener('input', formatPhoneNumber);
    document.getElementById('telephone2').addEventListener('input', formatPhoneNumber);
    document.getElementById('registerPhone').addEventListener('input', formatPhoneNumber);
}

function handleLogin(e) {
    e.preventDefault();
    
    const password = document.getElementById('loginPassword').value.trim();
    
    if (!password) {
        showError('Veuillez saisir votre mot de passe');
        return;
    }
    
    // Vérifier le mot de passe dans Firebase
    database.ref('users').orderByChild('password').equalTo(password)
        .once('value')
        .then((snapshot) => {
            let userFound = false;
            
            snapshot.forEach((childSnapshot) => {
                const userData = childSnapshot.val();
                if (userData.status === 'approved') {
                    currentUser = userData.name;
                    localStorage.setItem('surveyUser', userData.name);
                    localStorage.setItem('surveyPassword', password);
                    userFound = true;
                    showMainInterface();
                } else if (userData.status === 'pending') {
                    showPendingMessage();
                    userFound = true;
                } else if (userData.status === 'rejected') {
                    showError('Votre demande a été refusée par l\'administrateur.');
                    userFound = true;
                }
            });
            
            if (!userFound) {
                showError('Mot de passe incorrect ou compte inexistant');
            }
        })
        .catch((error) => {
            console.error('Erreur de connexion:', error);
            showError('Erreur de connexion. Vérifiez votre connexion internet.');
        });
}

function handleRegistration(e) {
    e.preventDefault();
    
    const name = document.getElementById('registerName').value.trim();
    const phone = document.getElementById('registerPhone').value.trim();
    const password = document.getElementById('registerPassword').value.trim();
    
    if (!name || !phone || !password) {
        showError('Veuillez remplir tous les champs');
        return;
    }
    
    // Vérifier que le mot de passe n'existe pas déjà
    database.ref('users').orderByChild('password').equalTo(password)
        .once('value')
        .then((snapshot) => {
            if (snapshot.exists()) {
                showError('Ce mot de passe est déjà utilisé. Choisissez-en un autre.');
                return;
            }
            
            // Créer la demande d'inscription
            const registrationData = {
                name: name,
                phone: `+509${phone}`,
                password: password,
                status: 'pending',
                requestDate: Date.now(),
                requestDateReadable: new Date().toLocaleString('fr-FR')
            };
            
            // Sauvegarder dans Firebase
            database.ref('users').push(registrationData)
                .then(() => {
                    showPendingMessage();
                    registerSubmitForm.reset();
                })
                .catch((error) => {
                    console.error('Erreur d\'inscription:', error);
                    showError('Erreur lors de l\'inscription. Réessayez plus tard.');
                });
        })
        .catch((error) => {
            console.error('Erreur de vérification:', error);
            showError('Erreur de connexion. Vérifiez votre connexion internet.');
        });
}

function handleLogout() {
    // Arrêter la géolocalisation
    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }
    
    // Nettoyer les données locales
    localStorage.removeItem('surveyUser');
    localStorage.removeItem('surveyPassword');
    currentUser = null;
    currentPosition = null;
    
    // Afficher l'écran de connexion
    mainInterface.style.display = 'none';
    loginScreen.style.display = 'flex';
    
    // Réinitialiser les formulaires et messages
    loginSubmitForm.reset();
    registerSubmitForm.reset();
    hideError();
    hidePendingMessage();
    switchTab('login');
}

function showError(message) {
    loginError.textContent = message;
    loginError.style.display = 'block';
}

function hideError() {
    loginError.style.display = 'none';
}

function showPendingMessage() {
    pendingMessage.style.display = 'block';
    loginFormDiv.style.display = 'none';
    registerFormDiv.style.display = 'none';
    document.querySelector('.tabs').style.display = 'none';
}

function hidePendingMessage() {
    pendingMessage.style.display = 'none';
    document.querySelector('.tabs').style.display = 'flex';
}

function formatPhoneNumber(e) {
    let value = e.target.value.replace(/\D/g, ''); // Supprimer tout sauf les chiffres
    
    if (value.length >= 4) {
        value = value.substring(0, 4) + '-' + value.substring(4, 8);
    }
    
    e.target.value = value;
}

function showStatus(message, type) {
    const statusMessage = document.getElementById('statusMessage');
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    statusMessage.style.display = 'block';
    
    // Masquer le message après 5 secondes pour les messages de succès
    if (type === 'success') {
        setTimeout(() => {
            statusMessage.style.display = 'none';
        }, 5000);
    }
}

function showMainInterface() {
    loginScreen.style.display = 'none';
    mainInterface.style.display = 'flex';
    currentUserSpan.textContent = `👤 ${currentUser}`;
    
    // Initialiser la carte et la géolocalisation
    setTimeout(() => {
        initializeMap();
        startGeolocation();
        loadUserHouses();
    }, 100);
}

// ================================
// GESTION DE LA GÉOLOCALISATION
// ================================

function startGeolocation() {
    if (!navigator.geolocation) {
        showStatus('Géolocalisation non supportée par ce navigateur', 'error');
        return;
    }
    
    showStatus('Recherche de votre position...', 'warning');
    
    const options = {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000
    };
    
    // Position initiale
    navigator.geolocation.getCurrentPosition(
        handleLocationSuccess,
        handleLocationError,
        options
    );
    
    // Surveiller les changements de position
    watchId = navigator.geolocation.watchPosition(
        handleLocationSuccess,
        handleLocationError,
        options
    );
}

function handleLocationSuccess(position) {
    const lat = position.coords.latitude;
    const lng = position.coords.longitude;
    const accuracy = position.coords.accuracy;
    
    currentPosition = { lat, lng };
    
    // Mettre à jour l'affichage de la position
    currentLocationSpan.innerHTML = `
        📍 Lat: ${lat.toFixed(6)}<br>
        📍 Lng: ${lng.toFixed(6)}<br>
        🎯 Précision: ±${Math.round(accuracy)}m
    `;
    
    // Vérifier si on est dans la zone du village
    const distance = calculateDistance(VILLAGE_CENTER.lat, VILLAGE_CENTER.lng, lat, lng);
    
    if (distance <= VILLAGE_RADIUS) {
        showStatus('✅ Position détectée dans la zone du village', 'success');
    } else {
        showStatus(`⚠️ Vous êtes à ${Math.round(distance)}m du centre du village`, 'warning');
    }
    
    // Mettre à jour le marqueur sur la carte
    updateUserMarker();
}

function handleLocationError(error) {
    let message = '';
    switch (error.code) {
        case error.PERMISSION_DENIED:
            message = 'Accès à la géolocalisation refusé. Veuillez autoriser l\'accès à votre position.';
            break;
        case error.POSITION_UNAVAILABLE:
            message = 'Position non disponible.';
            break;
        case error.TIMEOUT:
            message = 'Délai d\'attente dépassé pour obtenir votre position.';
            break;
        default:
            message = 'Erreur de géolocalisation inconnue.';
            break;
    }
    
    showStatus(`❌ ${message}`, 'error');
    console.error('Erreur de géolocalisation:', error);
}

function showStatus(message, type) {
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    statusMessage.style.display = 'block';
    
    // Masquer le message après 5 secondes pour les messages de succès
    if (type === 'success') {
        setTimeout(() => {
            statusMessage.style.display = 'none';
        }, 5000);
    }
}

// ================================
// GESTION DE LA CARTE LEAFLET
// ================================

function initializeMap() {
    // Créer la carte centrée sur le village
    map = L.map('map').setView([VILLAGE_CENTER.lat, VILLAGE_CENTER.lng], 17);
    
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

function updateUserMarker() {
    if (!map || !currentPosition) return;
    
    // Supprimer l'ancien marqueur utilisateur
    if (userMarker) {
        map.removeLayer(userMarker);
    }
    
    // Ajouter le nouveau marqueur utilisateur
    userMarker = L.marker([currentPosition.lat, currentPosition.lng], {
        icon: L.icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34]
        })
    }).addTo(map);
    
    userMarker.bindPopup(`📱 Votre position<br>👤 ${currentUser}`);
}

// ================================
// GESTION DES MAISONS
// ================================

function handleHouseSubmit(e) {
    e.preventDefault();
    
    if (!currentPosition) {
        showStatus('❌ Position non disponible. Veuillez attendre la géolocalisation.', 'error');
        return;
    }
    
    // Vérifier si on est dans la zone du village
    const distance = calculateDistance(VILLAGE_CENTER.lat, VILLAGE_CENTER.lng, currentPosition.lat, currentPosition.lng);
    if (distance > VILLAGE_RADIUS) {
        if (!confirm(`Vous êtes à ${Math.round(distance)}m du centre du village. Voulez-vous tout de même enregistrer cette maison ?`)) {
            return;
        }
    }
    
    // Récupérer les données du formulaire
    const formData = new FormData(houseForm);
    const houseData = {
        agent: currentUser,
        adresse: formData.get('adresse'),
        titulaire: formData.get('titulaire'),
        telephone1: `+509${formData.get('telephone1')}`,
        telephone2: formData.get('telephone2') ? `+509${formData.get('telephone2')}` : '',
        lat: currentPosition.lat,
        lng: currentPosition.lng,
        nb_personnes: parseInt(formData.get('nbPersonnes')),
        interet: formData.get('interet'),
        commentaire: formData.get('commentaire') || '',
        timestamp: Date.now(),
        date_readable: new Date().toLocaleString('fr-FR')
    };
    
    // Sauvegarder dans Firebase
    saveHouseToFirebase(houseData);
}

function saveHouseToFirebase(houseData) {
    // Désactiver le bouton de soumission
    const submitBtn = document.getElementById('submitBtn');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = '⏳ Enregistrement...';
    submitBtn.disabled = true;
    
    // Référence à la collection des maisons
    const housesRef = database.ref('maisons');
    
    // Ajouter la maison avec un ID automatique
    housesRef.push(houseData)
        .then(() => {
            showStatus('✅ Maison enregistrée avec succès!', 'success');
            
            // Réinitialiser le formulaire
            houseForm.reset();
            
            // Ajouter le marqueur sur la carte
            addHouseMarker(houseData);
            
            // Mettre à jour les statistiques
            updatePersonalStats();
        })
        .catch((error) => {
            showStatus('❌ Erreur lors de l\'enregistrement: ' + error.message, 'error');
            console.error('Erreur Firebase:', error);
        })
        .finally(() => {
            // Réactiver le bouton
            submitBtn.textContent = originalText;
            submitBtn.disabled = false;
        });
}

function loadUserHouses() {
    // Charger toutes les maisons de l'utilisateur actuel
    database.ref('maisons').orderByChild('agent').equalTo(currentUser)
        .on('value', (snapshot) => {
            // Nettoyer les marqueurs existants
            clearUserHouseMarkers();
            
            let houseCount = 0;
            let totalPersons = 0;
            
            snapshot.forEach((childSnapshot) => {
                const house = childSnapshot.val();
                houseCount++;
                totalPersons += house.nb_personnes;
                
                // Ajouter le marqueur sur la carte
                addHouseMarker(house);
            });
            
            // Mettre à jour les statistiques
            houseCountSpan.textContent = houseCount;
            personCountSpan.textContent = totalPersons;
        });
}

function clearUserHouseMarkers() {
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
    
    // Contenu du popup
    const popupContent = `
        <div class="custom-popup">
            <h4>🏠 Maison enregistrée</h4>
            <p><strong>📍 Adresse:</strong> ${house.adresse}</p>
            <p><strong>� Titulaire:</strong> ${house.titulaire}</p>
            <p><strong>📱 Téléphone:</strong> ${house.telephone1}</p>
            ${house.telephone2 ? `<p><strong>📱 Tél. 2:</strong> ${house.telephone2}</p>` : ''}
            <p><strong>👥 Personnes:</strong> ${house.nb_personnes}</p>
            <p><strong>📊 Intérêt:</strong> <span class="popup-interest ${house.interet.toLowerCase().replace('ê', 'e')}">${house.interet}</span></p>
            <p><strong>🕐 Agent:</strong> ${house.agent}</p>
            <p><strong>📅 Date:</strong> ${house.date_readable}</p>
            ${house.commentaire ? `<p><strong>💬 Commentaire:</strong> ${house.commentaire}</p>` : ''}
        </div>
    `;
    
    marker.bindPopup(popupContent);
    
    // Ajouter à la liste des marqueurs
    houseMarkers.push(marker);
}

function updatePersonalStats() {
    // Cette fonction est appelée automatiquement via l'écoute Firebase
    // dans loadUserHouses()
}

// ================================
// FONCTIONS UTILITAIRES
// ================================

function calculateDistance(lat1, lon1, lat2, lon2) {
    // Utilise la formule de haversine pour calculer la distance entre deux points
    const R = 6371e3; // Rayon de la Terre en mètres
    const φ1 = lat1 * Math.PI/180; // φ, λ en radians
    const φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1) * Math.PI/180;
    const Δλ = (lon1-lon2) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    const d = R * c; // Distance en mètres
    return d;
}

// ================================
// GESTION DES ERREURS GLOBALES
// ================================

window.addEventListener('error', function(e) {
    console.error('Erreur de l\'application:', e.error);
    showStatus('Une erreur est survenue. Veuillez recharger la page.', 'error');
});

// ================================
// NETTOYAGE LORS DE LA FERMETURE
// ================================

window.addEventListener('beforeunload', function() {
    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
    }
});